import { Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import prisma from '../config/database';
import { AppError } from '../utils/AppError';
import { AuthRequest } from '@/types/express';
import { runWithRlsContext } from '../config/rlsContext';

interface UserCache {
  id: string;
  name: string;
  email: string;
  currency: string;
  darkMode: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  expiresAt: number;
}

const userCache = new Map<string, UserCache>();
const CACHE_TTL = 5 * 60 * 1000;

// 🛡️ Pruning: Evita Memory Leak deletando cache expirado a cada 10 min
setInterval(() => {
  const now = Date.now();
  for (const [userId, data] of userCache.entries()) {
    if (data.expiresAt < now) userCache.delete(userId);
  }
}, 10 * 60 * 1000).unref();

const getCachedUser = async (userId: string): Promise<UserCache | null> => {
  const cached = userCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, currency: true, darkMode: true, emailVerifiedAt: true, createdAt: true },
  });

  if (!user) return null;
  const userData: UserCache = { ...user, expiresAt: Date.now() + CACHE_TTL };
  userCache.set(userId, userData);
  return userData;
};

export const invalidateUserCache = (userId: string): void => {
  userCache.delete(userId);
};

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Token de acesso inválido ou ausente', 401);
    }

    const token = authHeader.substring(7);
    const payload = verifyAccessToken(token);

    // Contexto de RLS do usuário: vale para a consulta abaixo e para todo
    // o restante da requisição (next dentro do run).
    await runWithRlsContext({ mode: 'user', userId: payload.userId }, async () => {
      const user = await getCachedUser(payload.userId);

      if (!user) throw new AppError('Usuário não encontrado ou conta desativada', 404);

      req.user = { userId: user.id, emailVerifiedAt: user.emailVerifiedAt };

      next();
    });
  } catch (error) {
    next(error);
  }
};
