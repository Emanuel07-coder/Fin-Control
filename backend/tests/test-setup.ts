// Trava de segurança: testes de integração fazem deleteMany e NUNCA podem
// rodar contra um banco que não seja descartável/de teste.
const url = process.env.DATABASE_URL ?? '';
let dbName = '';
try { dbName = new URL(url).pathname.replace('/', ''); } catch { /* inválida */ }
if (process.env.NODE_ENV !== 'test' || !/test/i.test(dbName)) {
  throw new Error(
    `Testes backend bloqueados: exige NODE_ENV=test e DATABASE_URL de banco de teste (nome contendo "test"). Banco atual: "${dbName || 'desconhecido'}".`
  );
}
