import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { AppError } from '../utils/AppError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Login/cadastro não têm sessão prévia; refresh é o bootstrap da sessão após
// recarregar a página (o frontend ainda não conhece o token CSRF) e exige
// header customizado, o que já dispara preflight CORS em origem cruzada.
const EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  // Endpoints públicos acionados por link de e-mail: quem clica pode não
  // conhecer o token CSRF da sessão (ou nem ter sessão).
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/verify-email',
]);

export const parseCookies = (req: Request): Record<string, string> => {
  const header = req.headers.cookie ?? '';
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name) cookies[name] = decodeURIComponent(rest.join('=') ?? '');
  }
  return cookies;
};

export const csrfProtection = (req: Request, _res: Response, next: NextFunction): void => {
  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) return next();
  const cookies = parseCookies(req);
  // Requisições puramente Bearer, sem cookies de sessão, não são alvo de CSRF.
  if (!cookies.refreshToken && !cookies.csrfToken) return next();
  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = cookies.csrfToken ?? '';
  const provided = typeof headerToken === 'string' ? headerToken : '';
  const valid =
    provided.length > 0 &&
    provided.length === cookieToken.length &&
    crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(cookieToken));
  if (!valid) return next(new AppError('Token CSRF inválido ou ausente', 403));
  return next();
};
