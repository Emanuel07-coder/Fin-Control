import crypto from 'node:crypto';
import { prisma, withRlsTransaction } from '../config/database';
import { AppError } from '../utils/AppError';
import { AccountInput, AccountUpdateInput, TransferInput } from '../utils/schemas';

/**
 * Contas do usuário. Saldo atual = saldo inicial + receitas - despesas
 * das transações vinculadas à conta (transferências entram como despesa
 * na origem e receita no destino, vinculadas por transferGroupId, e são
 * excluídas dos totais do dashboard para não inflar receita/despesa).
 */

export const assertAccessibleAccount = async (userId: string, accountId: string) => {
  const account = await prisma.account.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new AppError('Conta não encontrada', 404);
  return account;
};

const withBalance = async <T extends { id: string; initialBalance: number }>(account: T) => {
  const grouped = await prisma.transaction.groupBy({
    by: ['type'],
    where: { accountId: account.id },
    _sum: { amount: true },
  });
  const income = grouped.find((g: { type: string }) => g.type === 'INCOME')?._sum.amount ?? 0;
  const expense = grouped.find((g: { type: string }) => g.type === 'EXPENSE')?._sum.amount ?? 0;
  return { ...account, balance: account.initialBalance + income - expense };
};

export const getAccountsService = async (userId: string) => {
  const accounts = await prisma.account.findMany({
    where: { userId },
    orderBy: { name: 'asc' },
  });
  return { accounts: await Promise.all(accounts.map(withBalance)) };
};

export const createAccountService = async (userId: string, data: AccountInput) => {
  const account = await prisma.account.create({
    data: { userId, name: data.name, initialBalance: data.initialBalance },
  });
  return { account: await withBalance(account), statusCode: 201 };
};

export const updateAccountService = async (
  userId: string,
  accountId: string,
  data: AccountUpdateInput,
) => {
  await assertAccessibleAccount(userId, accountId);
  const account = await prisma.account.update({
    where: { id: accountId },
    data: { name: data.name, initialBalance: data.initialBalance },
  });
  return { account: await withBalance(account) };
};

export const deleteAccountService = async (userId: string, accountId: string) => {
  await assertAccessibleAccount(userId, accountId);
  // Transações vinculadas ficam sem conta (onDelete: SetNull), sem apagar histórico.
  await prisma.account.delete({ where: { id: accountId } });
  return { id: accountId };
};

export const createTransferService = async (userId: string, data: TransferInput) => {
  const [from, to] = await Promise.all([
    assertAccessibleAccount(userId, data.fromAccountId),
    assertAccessibleAccount(userId, data.toAccountId),
  ]);
  // Categoria neutra para o par da transferência.
  let category = await prisma.category.findFirst({
    where: {
      name: 'Transferência',
      OR: [{ userId }, { userId: null, isDefault: true }],
    },
  });
  if (!category) {
    category = await prisma.category.create({
      data: { userId, name: 'Transferência', color: '#6B7280', icon: 'repeat', type: 'BOTH' },
    });
  }
  const transferGroupId = crypto.randomUUID();
  const date = new Date(data.date);
  const description = data.description || `Transferência ${from.name} → ${to.name}`;
  const [outgoing, incoming] = await withRlsTransaction(async (tx) => {
    const out = await tx.transaction.create({
      data: {
        userId, categoryId: category.id, accountId: from.id, type: 'EXPENSE',
        amount: data.amount, description, date, transferGroupId,
      },
      include: { category: true, account: true },
    });
    const inc = await tx.transaction.create({
      data: {
        userId, categoryId: category.id, accountId: to.id, type: 'INCOME',
        amount: data.amount, description, date, transferGroupId,
      },
      include: { category: true, account: true },
    });
    return [out, inc] as const;
  });
  return { transfer: { transferGroupId, outgoing, incoming }, statusCode: 201 };
};
