import type { prisma as PrismaLike } from '../config/database';
import { AppError } from '../utils/AppError';

interface ChartItem { name: string; value: number; color: string }

/**
 * Agrega receitas/despesas por categoria no banco (groupBy), sem carregar
 * todas as transações em memória. Valores em centavos.
 */
export async function getChartsData(
  prisma: typeof PrismaLike,
  userId: string,
  start: Date,
  end: Date,
): Promise<{ expensesByCategory: ChartItem[]; incomesByCategory: ChartItem[]; balance: ChartItem[] }> {
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new AppError('Datas inválidas: startDate e endDate devem ser datas válidas.', 400);
  }
  const grouped = await prisma.transaction.groupBy({
    by: ['type', 'categoryId'],
    where: { userId, transferGroupId: null, date: { gte: start, lte: end } },
    _sum: { amount: true },
  });
  const categories = await prisma.category.findMany({
    where: { id: { in: grouped.map((g) => g.categoryId) } },
    select: { id: true, name: true, color: true },
  });
  const byId = new Map(categories.map((c) => [c.id, c]));
  const expensesByCategory: ChartItem[] = [];
  const incomesByCategory: ChartItem[] = [];
  let totalIncome = 0;
  let totalExpense = 0;
  for (const row of grouped) {
    const category = byId.get(row.categoryId);
    if (!category) continue;
    const value = row._sum.amount ?? 0;
    const item = { name: category.name, value, color: category.color };
    if (row.type === 'EXPENSE') { totalExpense += value; expensesByCategory.push(item); }
    else { totalIncome += value; incomesByCategory.push(item); }
  }
  expensesByCategory.sort((a, b) => b.value - a.value);
  incomesByCategory.sort((a, b) => b.value - a.value);
  return {
    expensesByCategory,
    incomesByCategory,
    balance: [
      { name: 'Receitas', value: totalIncome, color: '#10B981' },
      { name: 'Despesas', value: totalExpense, color: '#EF4444' },
    ],
  };
}
