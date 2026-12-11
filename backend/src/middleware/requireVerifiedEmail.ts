import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types/express';
import prisma from '../config/database';
import { AppError } from '../utils/AppError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Bloqueia ESCRITAS de dados (transações, categorias, contas, orçamentos,
 * importação) enquanto o e-mail não foi verificado. Leitura continua livre,
 * assim como auth, reenvio de verificação, perfil, exportação e exclusão
 * de conta (essas rotas simplesmente não usam este middleware).
 *
 * Deve rodar depois de authenticateToken, que já anexa emailVerifiedAt;
 * se ele não vier (ex.: token válido mas cache antigo), consulta o banco.
 */
export const requireVerifiedEmail = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (SAFE_METHODS.has(req.method)) return next();
    if (!req.user) throw new AppError('Usuário não autenticado', 401);

    let verifiedAt = req.user.emailVerifiedAt;
    if (verifiedAt === undefined) {
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { emailVerifiedAt: true },
      });
      verifiedAt = user?.emailVerifiedAt ?? null;
    }

    if (!verifiedAt) {
      throw new AppError(
        'Verifique seu e-mail para criar ou alterar dados. Reenviamos o link se precisar.',
        403,
        'EMAIL_NOT_VERIFIED',
      );
    }
    return next();
  } catch (error) {
    return next(error);
  }
};
