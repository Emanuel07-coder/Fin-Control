import { NextFunction, Request, Response } from 'express';
import { runWithRlsContext } from '../config/rlsContext';

/**
 * Fluxos públicos de autenticação (login, cadastro, refresh, recuperação
 * e verificação de e-mail): marca o contexto de RLS como 'auth', que nas
 * policies libera só as tabelas de autenticação. Rotas autenticadas NÃO
 * usam isto — o authenticateToken define o contexto do usuário.
 */
export const rlsAuthMode = (_req: Request, _res: Response, next: NextFunction): void => {
  runWithRlsContext({ mode: 'auth' }, () => next());
};
