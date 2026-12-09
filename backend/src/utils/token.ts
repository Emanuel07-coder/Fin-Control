import { Response } from 'express';
import crypto from 'node:crypto';
import { signAccessToken, signRefreshToken, verifyRefreshTokenSignature, rotateRefreshToken, revokeAllRefreshTokens, JWTPayload } from './jwt';

export const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const CSRF_TOKEN_MAX_AGE = REFRESH_TOKEN_MAX_AGE;

const cookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    secure: isProduction,
    // Frontend (Vercel) e backend (Render) são cross-site em produção:
    // SameSite=None + Secure é necessário para o cookie de refresh viajar.
    // Em desenvolvimento local, Strict basta e é mais restritivo.
    sameSite: (isProduction ? 'none' : 'strict') as 'none' | 'strict',
    path: '/',
  };
};

export const generateCsrfToken = (): string => crypto.randomBytes(64).toString('hex');

export const setAuthCookies = (
  res: Response,
  { refreshToken, csrfToken }: { accessToken?: string; refreshToken: string; csrfToken: string }
) => {
  const options = cookieOptions();
  res.cookie('refreshToken', refreshToken, { ...options, httpOnly: true, maxAge: REFRESH_TOKEN_MAX_AGE });
  res.cookie('csrfToken', csrfToken, { ...options, httpOnly: false, maxAge: CSRF_TOKEN_MAX_AGE });
};

export const clearAuthCookies = (res: Response) => {
  const options = cookieOptions();
  res.clearCookie('refreshToken', { ...options, httpOnly: true });
  res.clearCookie('csrfToken', options);
};

export const generateAuthTokens = (userId: string): { accessToken: string; refreshToken: string } => {
  const payload: JWTPayload = { userId, id: userId };
  return { accessToken: signAccessToken(payload), refreshToken: signRefreshToken(payload) };
};

export const refreshAuthTokens = async (
  oldRefreshToken: string
): Promise<{ accessToken: string; refreshToken: string; userId: string }> => {
  // Só a assinatura aqui: a rotação detecta reuso de token já rotacionado
  // e revoga todas as sessões nesse caso.
  const payload = verifyRefreshTokenSignature(oldRefreshToken);
  const newRefreshToken = await rotateRefreshToken(payload.userId, oldRefreshToken);
  const accessToken = signAccessToken({ userId: payload.userId, id: payload.userId });
  return { accessToken, refreshToken: newRefreshToken, userId: payload.userId };
};

export const revokeUserSessions = async (userId: string): Promise<void> => {
  await revokeAllRefreshTokens(userId);
};
