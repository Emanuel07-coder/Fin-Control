import { Response } from 'express';
import { AuthRequest } from '../types/express';
import prisma from '../config/database';
import { AppError } from '../utils/AppError';
import PDFDocument from 'pdfkit';
import { Prisma } from '@prisma/client';
import { exportRequestSchema, currentPasswordSchema } from '../utils/schemas';
import { assertCurrentPassword } from '../utils/reauth';

const formatCurrency = (value: number): string =>
  (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatDate = (date: Date): string =>
  `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;

/** Neutraliza CSV injection (células que planilhas interpretam como fórmula). */
export const sanitizeCsvCell = (value: string): string => {
  const cleaned = value.replace(/[\r\n]/g, ' ');
  const safe = /^[=+\-@\t]/.test(cleaned.trimStart()) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Usuário não autenticado', 401);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, currency: true, darkMode: true, emailVerifiedAt: true, createdAt: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  res.status(200).json({ message: 'Perfil carregado', data: user });
};

const BATCH = 500;
type TxWithCategory = Prisma.TransactionGetPayload<{ include: { category: true } }>;
async function* transactionBatches(where: Prisma.TransactionWhereInput): AsyncGenerator<TxWithCategory[]> {
  let cursor: string | undefined;
  for (;;) {
    const batch = await prisma.transaction.findMany({
      where, include: { category: true }, orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: BATCH, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (batch.length === 0) return;
    yield batch;
    cursor = batch[batch.length - 1].id;
    if (batch.length < BATCH) return;
  }
}

export const exportTransactions = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Usuário não autenticado', 401);
  // POST com reautenticação: { password, format?, startDate?, endDate? }
  const { password, format, startDate: startStr, endDate: endStr } =
    exportRequestSchema.parse(req.body ?? {});
  await assertCurrentPassword(userId, password);
  const startDate = startStr ? new Date(startStr) : undefined;
  const endDate = endStr ? new Date(endStr) : undefined;
  const where: Prisma.TransactionWhereInput = { userId };
  if (startDate || endDate) {
    where.date = {};
    if (startDate) (where.date as Prisma.DateTimeFilter).gte = startDate;
    if (endDate) (where.date as Prisma.DateTimeFilter).lte = endDate;
  }

  if (format === 'pdf') {
    const totals = await prisma.transaction.groupBy({ by: ['type'], where, _sum: { amount: true } });
    const totalIncome = totals.find((t) => t.type === 'INCOME')?._sum.amount ?? 0;
    const totalExpense = totals.find((t) => t.type === 'EXPENSE')?._sum.amount ?? 0;
    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=transactions.pdf');
    doc.pipe(res);
    doc.fontSize(20).text('FinControl - Relatório de Transações', { align: 'center' });
    doc.moveDown();
    const periodText = startDate && endDate
      ? `Periodo: ${formatDate(startDate)} a ${formatDate(endDate)}`
      : startDate ? `A partir de: ${formatDate(startDate)}`
      : endDate ? `Até: ${formatDate(endDate)}`
      : `Gerado em: ${formatDate(new Date())}`;
    doc.fontSize(12).text(periodText, { align: 'center' });
    doc.moveDown(2);
    doc.fontSize(14).text('Resumo', { underline: true });
    doc.fontSize(12);
    doc.text(`Total de Receitas: ${formatCurrency(totalIncome)}`);
    doc.text(`Total de Despesas: ${formatCurrency(totalExpense)}`);
    doc.text(`Saldo: ${formatCurrency(totalIncome - totalExpense)}`);
    doc.moveDown(2);
    doc.fontSize(14).text('Transações', { underline: true });
    doc.moveDown();
    let y = doc.y;
    doc.fontSize(10);
    doc.text('Data', 50, y, { width: 80 }); doc.text('Tipo', 130, y, { width: 60 });
    doc.text('Categoria', 190, y, { width: 100 }); doc.text('Valor', 290, y, { width: 80 });
    doc.text('Descrição', 370, y, { width: 150 });
    doc.moveTo(50, y + 15).lineTo(520, y + 15).stroke();
    y += 25;
    for await (const batch of transactionBatches(where)) {
      for (const tx of batch) {
        if (y > 700) { doc.addPage(); y = 50; }
        doc.text(formatDate(new Date(tx.date)), 50, y, { width: 80 });
        doc.text(tx.type === 'INCOME' ? 'Receita' : 'Despesa', 130, y, { width: 60 });
        doc.text(tx.category?.name || 'Sem categoria', 190, y, { width: 100 });
        doc.text(`${tx.type === 'INCOME' ? '+' : '-'}${formatCurrency(tx.amount)}`, 290, y, { width: 80 });
        doc.text((tx.description || '-').substring(0, 30), 370, y, { width: 150 });
        y += 20;
      }
    }
    doc.end();
    return;
  }

  res.header('Content-Type', 'text/csv; charset=utf-8');
  res.attachment('transactions.csv');
  res.write('ID,Data,Tipo,Categoria,Valor,Descricao\n');
  for await (const batch of transactionBatches(where)) {
    for (const tx of batch) {
      res.write([
        sanitizeCsvCell(tx.id),
        sanitizeCsvCell(tx.date.toISOString().split('T')[0]),
        sanitizeCsvCell(tx.type),
        sanitizeCsvCell(tx.category?.name ?? 'Sem categoria'),
        sanitizeCsvCell((tx.amount / 100).toFixed(2)),
        sanitizeCsvCell(tx.description ?? ''),
      ].join(',') + '\n');
    }
  }
  res.end();
};

export const exportUserData = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Usuário não autenticado', 401);
  // POST com reautenticação: { password }
  const { password } = currentPasswordSchema.parse(req.body ?? {});
  await assertCurrentPassword(userId, password);
  const [user, categories, budgets] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, currency: true, darkMode: true, emailVerifiedAt: true, createdAt: true },
    }),
    prisma.category.findMany({ where: { userId }, orderBy: { name: 'asc' } }),
    prisma.budget.findMany({ where: { userId }, include: { category: true }, orderBy: { month: 'desc' } }),
  ]);
  if (!user) throw new AppError('Usuário não encontrado', 404);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition',
    `attachment; filename=fincontrol-export-${userId}-${new Date().toISOString().split('T')[0]}.json`);
  // JSON em streaming por lotes, sem carregar todas as transações em memória.
  res.write(`{"exportedAt":${JSON.stringify(new Date().toISOString())},"user":${JSON.stringify(user)},` +
    `"categories":${JSON.stringify(categories)},"budgets":${JSON.stringify(budgets)},"transactions":[`);
  let first = true;
  for await (const batch of transactionBatches({ userId })) {
    for (const tx of batch) {
      res.write((first ? '' : ',') + JSON.stringify(tx));
      first = false;
    }
  }
  res.end(']}');
};
