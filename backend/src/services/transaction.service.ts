import crypto from 'node:crypto';
import { prisma } from '../config/database';
import { AppError } from '../utils/AppError';
import { TransactionInput, TransactionUpdateInput } from '../utils/schemas';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { assertAccessibleCategory } from './category.service';
import { occurrenceDate } from '../utils/recurrence';

const validDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data inválida');
export const transactionFiltersSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  categoryId: z.string().optional(),
  type: z.enum(['INCOME', 'EXPENSE']).optional(),
  startDate: validDate.optional(),
  endDate: validDate.optional(),
}).refine((v) => !v.startDate || !v.endDate || Date.parse(v.startDate) <= Date.parse(v.endDate), {
  message: 'Data inicial deve ser anterior à data final',
});
export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

export const getTransactionsService = async (userId: string, filters: TransactionFilters) => {
  if (!userId) throw new AppError('Usuário não autenticado', 401);
  const { page, limit, categoryId, type, startDate, endDate } = filters;
  const where: Prisma.TransactionWhereInput = { userId };
  if (categoryId) where.categoryId = categoryId;
  if (type) where.type = type;
  if (startDate || endDate) {
    where.date = {};
    if (startDate) (where.date as Prisma.DateTimeFilter).gte = new Date(startDate);
    if (endDate) (where.date as Prisma.DateTimeFilter).lte = new Date(endDate);
  }
  const [transactions, total] = await Promise.all([
    prisma.transaction.findMany({
      where, include: { category: true }, orderBy: { date: 'desc' },
      skip: (page - 1) * limit, take: limit,
    }),
    prisma.transaction.count({ where }),
  ]);
  return { transactions, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
};

export const getTransactionService = async (userId: string, transactionId: string) => {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, userId }, include: { category: true },
  });
  if (!transaction) throw new AppError('Transação não encontrada', 404);
  return { transaction };
};

export const createTransactionService = async (userId: string, data: TransactionInput) => {
  await assertAccessibleCategory(userId, data.categoryId);
  const baseDate = new Date(data.date);
  if (data.recurrence === 'NONE') {
    const transaction = await prisma.transaction.create({
      data: { userId, categoryId: data.categoryId, type: data.type, amount: data.amount,
        description: data.description, date: baseDate, recurrence: data.recurrence },
      include: { category: true },
    });
    return { transaction, statusCode: 201 };
  }
  const groupId = crypto.randomUUID();
  const installments: Prisma.TransactionCreateManyInput[] = Array.from({ length: 12 }, (_, i) => ({
    userId, categoryId: data.categoryId, type: data.type, amount: data.amount,
    description: data.description, date: occurrenceDate(baseDate, data.recurrence, i + 1),
    recurrence: data.recurrence, recurrenceGroupId: groupId, recurrenceIndex: i + 1,
  }));
  const transaction = await prisma.$transaction(async (tx) => {
    const main = await tx.transaction.create({
      data: { userId, categoryId: data.categoryId, type: data.type, amount: data.amount,
        description: data.description, date: baseDate, recurrence: data.recurrence,
        recurrenceGroupId: groupId, recurrenceIndex: 0 },
      include: { category: true },
    });
    await tx.transaction.createMany({ data: installments });
    return main;
  });
  return { transaction, statusCode: 201 };
};

export const updateTransactionService = async (
  userId: string, transactionId: string, data: TransactionUpdateInput, scope: 'single' | 'series' = 'single',
) => {
  const existing = await prisma.transaction.findFirst({ where: { id: transactionId, userId } });
  if (!existing) throw new AppError('Transação não encontrada', 404);
  if (data.categoryId) await assertAccessibleCategory(userId, data.categoryId);
  const updated = await prisma.transaction.update({
    where: { id: transactionId },
    data: { categoryId: data.categoryId, type: data.type, amount: data.amount,
      description: data.description, date: data.date ? new Date(data.date) : undefined,
      recurrence: data.recurrence },
    include: { category: true },
  });
  if (scope === 'series' && existing.recurrenceGroupId) {
    // Atualiza as ocorrências futuras da série (sem mexer nas datas delas).
    await prisma.transaction.updateMany({
      where: { userId, recurrenceGroupId: existing.recurrenceGroupId,
        recurrenceIndex: { gt: existing.recurrenceIndex ?? 0 } },
      data: { categoryId: data.categoryId, type: data.type, amount: data.amount,
        description: data.description },
    });
  }
  return { transaction: updated };
};

export const deleteTransactionService = async (
  userId: string, transactionId: string, scope: 'single' | 'series' = 'single',
) => {
  const existing = await prisma.transaction.findFirst({ where: { id: transactionId, userId } });
  if (!existing) throw new AppError('Transação não encontrada', 404);
  if (scope === 'series' && existing.recurrenceGroupId) {
    await prisma.transaction.deleteMany({
      where: { userId, recurrenceGroupId: existing.recurrenceGroupId,
        recurrenceIndex: { gte: existing.recurrenceIndex ?? 0 } },
    });
  } else {
    await prisma.transaction.delete({ where: { id: transactionId } });
  }
  return { id: transactionId };
};
