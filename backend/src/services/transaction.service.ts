import crypto from 'node:crypto';
import { prisma, withRlsTransaction } from '../config/database';
import { AppError } from '../utils/AppError';
import { TransactionInput, TransactionUpdateInput, TransactionBatchInput } from '../utils/schemas';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { assertAccessibleCategory } from './category.service';
import { occurrenceDate } from '../utils/recurrence';
import { assertAccessibleAccount } from './account.service';
import { normalizeDescription, importFingerprintFor } from '../utils/importFingerprint';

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
      where, include: { category: true, account: true }, orderBy: { date: 'desc' },
      skip: (page - 1) * limit, take: limit,
    }),
    prisma.transaction.count({ where }),
  ]);
  return { transactions, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
};

export const getTransactionService = async (userId: string, transactionId: string) => {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, userId }, include: { category: true, account: true },
  });
  if (!transaction) throw new AppError('Transação não encontrada', 404);
  return { transaction };
};

export const createTransactionService = async (userId: string, data: TransactionInput) => {
  await assertAccessibleCategory(userId, data.categoryId, data.type);
  if (data.accountId) await assertAccessibleAccount(userId, data.accountId);
  const baseDate = new Date(data.date);
  if (data.recurrence === 'NONE') {
    const transaction = await prisma.transaction.create({
      data: { userId, categoryId: data.categoryId, type: data.type, amount: data.amount, accountId: data.accountId ?? null,
        description: data.description, date: baseDate, recurrence: data.recurrence },
      include: { category: true, account: true },
    });
    return { transaction, statusCode: 201 };
  }
  const groupId = crypto.randomUUID();
  const installments: Prisma.TransactionCreateManyInput[] = Array.from({ length: 12 }, (_, i) => ({
    userId, categoryId: data.categoryId, type: data.type, amount: data.amount, accountId: data.accountId ?? null,
    description: data.description, date: occurrenceDate(baseDate, data.recurrence, i + 1),
    recurrence: data.recurrence, recurrenceGroupId: groupId, recurrenceIndex: i + 1,
  }));
  const transaction = await withRlsTransaction(async (tx) => {
    const main = await tx.transaction.create({
      data: { userId, categoryId: data.categoryId, type: data.type, amount: data.amount, accountId: data.accountId ?? null,
        description: data.description, date: baseDate, recurrence: data.recurrence,
        recurrenceGroupId: groupId, recurrenceIndex: 0 },
      include: { category: true, account: true },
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
  await assertAccessibleCategory(userId, data.categoryId ?? existing.categoryId, data.type ?? existing.type);
  if (data.accountId) await assertAccessibleAccount(userId, data.accountId);
  // Item + ocorrências futuras da série na mesma transação: ou atualiza
  // tudo, ou nada (sem série meio-atualizada se algo falhar no meio).
  const updated = await withRlsTransaction(async (tx) => {
    const main = await tx.transaction.update({
      where: { id: transactionId },
      data: { categoryId: data.categoryId, type: data.type, amount: data.amount, accountId: data.accountId,
        description: data.description, date: data.date ? new Date(data.date) : undefined,
        recurrence: data.recurrence },
      include: { category: true, account: true },
    });
    if (scope === 'series' && existing.recurrenceGroupId) {
      // Atualiza as ocorrências futuras da série (sem mexer nas datas delas).
      await tx.transaction.updateMany({
        where: { userId, recurrenceGroupId: existing.recurrenceGroupId,
          recurrenceIndex: { gt: existing.recurrenceIndex ?? 0 } },
        data: { categoryId: data.categoryId, type: data.type, amount: data.amount,
          description: data.description },
      });
    }
    return main;
  });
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


/**
 * Importação em lote (extrato): valida categoria/conta, pula duplicados
 * (mesma data + tipo + valor + descrição, no banco ou dentro do lote)
 * e cria o restante numa única transação de banco.
 */
export const createTransactionsBatchService = async (
  userId: string,
  data: TransactionBatchInput,
) => {
  if (data.accountId) await assertAccessibleAccount(userId, data.accountId);
  const categoryIds = [...new Set(data.transactions.map((tx) => tx.categoryId))];
  for (const categoryId of categoryIds) {
    const types = new Set(
      data.transactions.filter((tx) => tx.categoryId === categoryId).map((tx) => tx.type),
    );
    for (const type of types) {
      await assertAccessibleCategory(userId, categoryId, type);
    }
  }

  const dates = data.transactions.map((tx) => new Date(tx.date));
  const minDate = new Date(Math.min(...dates.map((d) => d.getTime())));
  const maxDate = new Date(Math.max(...dates.map((d) => d.getTime())));
  maxDate.setUTCDate(maxDate.getUTCDate() + 1);
  const existing = await prisma.transaction.findMany({
    where: { userId, date: { gte: minDate, lt: maxDate } },
    select: { date: true, type: true, amount: true, description: true },
  });
  const keyOf = (tx: { date: Date | string; type: string; amount: number; description?: string | null }) =>
    `${new Date(tx.date).toISOString().slice(0, 10)}|${tx.type}|${tx.amount}|${normalizeDescription(tx.description)}`;
  const seen = new Set(existing.map(keyOf));

  const toCreate: Prisma.TransactionCreateManyInput[] = [];
  let skipped = 0;
  for (const tx of data.transactions) {
    const key = keyOf(tx);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    toCreate.push({
      userId,
      categoryId: tx.categoryId,
      accountId: data.accountId ?? null,
      type: tx.type,
      amount: tx.amount,
      description: tx.description,
      date: new Date(tx.date),
      recurrence: 'NONE',
      importFingerprint: importFingerprintFor(userId, tx),
    });
  }

  let created = 0;
  if (toCreate.length > 0) {
    // skipDuplicates + índice único do fingerprint: se outra importação
    // simultânea inserir a mesma linha entre a checagem acima e aqui,
    // o banco pula a duplicada em vez de duplicar ou falhar o lote.
    const result = await prisma.transaction.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
    created = result.count;
    skipped += toCreate.length - created;
  }
  return { created, skipped, statusCode: 201 };
};
