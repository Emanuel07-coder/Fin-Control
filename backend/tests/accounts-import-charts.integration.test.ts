import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/utils/app';
import { prisma } from '../src/config/database';

// Integração: contas, transferência, importação em lote e gráficos,
// sempre com isolamento entre dois usuários. Roda só contra banco de
// teste (trava em test-setup.ts), como no CI.
const BASE_URL = '/api';

const createVerifiedUser = async (prefix: string) => {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}@example.com`;
  const response = await request(app)
    .post(`${BASE_URL}/auth/register`)
    .set('X-Requested-With', 'XMLHttpRequest')
    .send({ name: `${prefix} User`, email, acceptedTerms: true, password: 'Test1234!' });
  const accessToken = response.body.data?.tokens?.accessToken || response.body.data?.accessToken;
  const userId = response.body.data?.user?.id as string;
  if (!accessToken || !userId) throw new Error(`Falha ao criar ${prefix}: ${JSON.stringify(response.body)}`);
  await prisma.user.update({ where: { email }, data: { emailVerifiedAt: new Date() } });
  return { accessToken, userId };
};

describe('Contas, transferência, importação e gráficos (integração)', () => {
  let a: { accessToken: string; userId: string };
  let b: { accessToken: string; userId: string };
  let categoryId: string;
  let accountA1: string;
  let accountA2: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    a = await createVerifiedUser('acc-a');
    b = await createVerifiedUser('acc-b');
    const cat = await request(app)
      .post(`${BASE_URL}/categories`)
      .set(auth(a.accessToken))
      .send({ name: 'Categoria Integração', color: '#00FF00', icon: 'test', type: 'BOTH' })
      .expect(201);
    categoryId = cat.body.data.id;
  });

  afterAll(async () => {
    for (const u of [a, b]) {
      try {
        await prisma.transaction.deleteMany({ where: { userId: u.userId } });
        await prisma.account.deleteMany({ where: { userId: u.userId } });
        await prisma.category.deleteMany({ where: { userId: u.userId } });
        await prisma.user.delete({ where: { id: u.userId } });
      } catch { /* limpeza best-effort */ }
    }
  });

  it('cria contas com saldo inicial e lista com saldo calculado', async () => {
    const r1 = await request(app).post(`${BASE_URL}/accounts`).set(auth(a.accessToken))
      .send({ name: 'Conta Corrente', initialBalance: 100000 }).expect(201);
    accountA1 = r1.body.data.id;
    const r2 = await request(app).post(`${BASE_URL}/accounts`).set(auth(a.accessToken))
      .send({ name: 'Poupança', initialBalance: 50000 }).expect(201);
    accountA2 = r2.body.data.id;

    const list = await request(app).get(`${BASE_URL}/accounts`).set(auth(a.accessToken)).expect(200);
    const corrente = list.body.data.find((x: { id: string }) => x.id === accountA1);
    expect(corrente.balance).toBe(100000);
  });

  it('isolamento: usuário B não vê nem altera contas do A', async () => {
    const listB = await request(app).get(`${BASE_URL}/accounts`).set(auth(b.accessToken)).expect(200);
    expect(listB.body.data.find((x: { id: string }) => x.id === accountA1)).toBeUndefined();
    await request(app).put(`${BASE_URL}/accounts/${accountA1}`).set(auth(b.accessToken))
      .send({ name: 'Invadida' }).expect(404);
    await request(app).delete(`${BASE_URL}/accounts/${accountA1}`).set(auth(b.accessToken)).expect(404);
  });

  it('transferência move saldo entre contas e fica fora dos totais do dashboard', async () => {
    await request(app).post(`${BASE_URL}/accounts/transfer`).set(auth(a.accessToken))
      .send({ fromAccountId: accountA1, toAccountId: accountA2, amount: 30000, date: new Date().toISOString() })
      .expect(201);

    const list = await request(app).get(`${BASE_URL}/accounts`).set(auth(a.accessToken)).expect(200);
    expect(list.body.data.find((x: { id: string }) => x.id === accountA1).balance).toBe(70000);
    expect(list.body.data.find((x: { id: string }) => x.id === accountA2).balance).toBe(80000);

    const dash = await request(app).get(`${BASE_URL}/dashboard`).set(auth(a.accessToken)).expect(200);
    // Totais não contam a transferência como receita/despesa…
    expect(dash.body.data.income).toBe(0);
    expect(dash.body.data.expense).toBe(0);
    expect(dash.body.data.balance).toBe(0);
    // …e as pernas da transferência não aparecem nas recentes.
    const recent = dash.body.data.recentTransactions as Array<{ amount: number; transferGroupId: string | null }>;
    expect(recent.every((tx) => tx.transferGroupId === null)).toBe(true);
    expect(recent.some((tx) => tx.amount === 30000)).toBe(false);
  });

  it('isolamento: B não transfere usando conta do A', async () => {
    const rb = await request(app).post(`${BASE_URL}/accounts`).set(auth(b.accessToken))
      .send({ name: 'Conta B', initialBalance: 0 }).expect(201);
    await request(app).post(`${BASE_URL}/accounts/transfer`).set(auth(b.accessToken))
      .send({ fromAccountId: accountA1, toAccountId: rb.body.data.id, amount: 1000, date: new Date().toISOString() })
      .expect(404);
  });

  it('importação em lote cria e ignora duplicados na segunda vez', async () => {
    const payload = {
      accountId: accountA1,
      transactions: [
        { categoryId, type: 'EXPENSE', amount: 12345, description: 'Importado 1', date: new Date().toISOString() },
        { categoryId, type: 'INCOME', amount: 54321, description: 'Importado 2', date: new Date().toISOString() },
      ],
    };
    const first = await request(app).post(`${BASE_URL}/transactions/batch`).set(auth(a.accessToken))
      .send(payload).expect(201);
    expect(first.body.data.created).toBe(2);

    const second = await request(app).post(`${BASE_URL}/transactions/batch`).set(auth(a.accessToken))
      .send(payload).expect(201);
    expect(second.body.data.created).toBe(0);
    expect(second.body.data.skipped).toBe(2);
  });

  it('gráficos agregam por categoria sem vazar dados do outro usuário', async () => {
    const charts = await request(app).get(`${BASE_URL}/dashboard/charts`).set(auth(a.accessToken)).expect(200);
    expect(JSON.stringify(charts.body.data)).toContain('Categoria Integração');

    const chartsB = await request(app).get(`${BASE_URL}/dashboard/charts`).set(auth(b.accessToken)).expect(200);
    expect(JSON.stringify(chartsB.body.data)).not.toContain('Categoria Integração');
  });

  it('excluir conta desvincula transações sem apagá-las', async () => {
    await request(app).delete(`${BASE_URL}/accounts/${accountA2}`).set(auth(a.accessToken)).expect(200);
    const txs = await request(app).get(`${BASE_URL}/transactions`).set(auth(a.accessToken)).expect(200);
    expect(txs.body.data.length).toBeGreaterThanOrEqual(2);
  });
});
