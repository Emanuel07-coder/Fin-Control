import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Contexto de RLS da requisição atual.
 *
 * - mode 'user': requisição autenticada; as policies do banco só enxergam
 *   linhas do próprio usuário (app.current_user_id).
 * - mode 'auth': fluxos públicos de autenticação (login, cadastro,
 *   refresh, recuperação/verificação). As policies liberam apenas as
 *   tabelas de autenticação (users, refresh_tokens, auth_tokens) nesse
 *   modo — tabelas de dados continuam negadas sem usuário.
 *
 * Sem contexto (testes, seed, health), nenhuma configuração é aplicada:
 * quem protege é o role da conexão (dono em dev/teste; em produção, o
 * role restrito + RLS_ENFORCED=true, ver docs/seguranca-rls.md).
 */
export interface RlsContext {
  mode: 'user' | 'auth';
  userId?: string;
  /** True dentro de withRlsTransaction: a operação já roda na transação
   *  que aplicou os settings, não deve abrir outra. */
  inTransaction?: boolean;
}

const storage = new AsyncLocalStorage<RlsContext>();

export const runWithRlsContext = <T>(context: RlsContext, fn: () => T): T =>
  storage.run(context, fn);

export const getRlsContext = (): RlsContext | undefined => storage.getStore();
