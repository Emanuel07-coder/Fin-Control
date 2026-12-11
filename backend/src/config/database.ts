import { PrismaClient } from '@prisma/client';
import { getRlsContext, runWithRlsContext } from './rlsContext';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const basePrisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = basePrisma;
}

/**
 * RLS real (ver docs/seguranca-rls.md): quando RLS_ENFORCED=true, cada
 * operação Prisma de uma requisição roda numa transação curta que aplica
 * app.current_user_id / app.auth_mode via set_config(..., true) — escopo
 * de transação, seguro com PgBouncer em modo transaction. As policies do
 * banco então só enxergam as linhas do usuário da sessão, mesmo que uma
 * consulta esqueça o filtro por userId.
 *
 * Sem a variável (dev, testes, ou produção ainda conectando como dono),
 * nada muda: as operações rodam como antes.
 */
const rlsEnforced = (): boolean => process.env.RLS_ENFORCED === 'true';

type TransactionClient = Parameters<Parameters<typeof basePrisma.$transaction>[0]>[0];

/** Transação interativa já com os settings de RLS aplicados. Use no lugar
 *  de prisma.$transaction em todo o código da aplicação. */
export const withRlsTransaction = async <T>(
  fn: (tx: TransactionClient) => Promise<T>,
): Promise<T> => {
  const context = getRlsContext();
  return basePrisma.$transaction(async (tx) => {
    if (rlsEnforced() && context) {
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${context.userId ?? ''}, true), set_config('app.auth_mode', ${context.mode === 'auth' ? 'auth' : ''}, true)`;
    }
    return context
      ? runWithRlsContext({ ...context, inTransaction: true }, () => fn(tx))
      : fn(tx);
  });
};

export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const context = getRlsContext();
        if (!rlsEnforced() || !context || context.inTransaction) {
          return query(args);
        }
        const delegate = model.charAt(0).toLowerCase() + model.slice(1);
        return withRlsTransaction(async (tx) => {
          const client = tx as unknown as Record<
            string,
            Record<string, (a: unknown) => Promise<unknown>>
          >;
          return client[delegate][operation](args);
        });
      },
    },
  },
});

export default prisma;
