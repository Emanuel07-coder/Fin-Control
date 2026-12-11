import { Request, Response } from 'express';
import { AuthRequest } from '../types/express';
import prisma from '../config/database';
import { hashPassword, comparePassword, DUMMY_PASSWORD_HASH } from '../utils/password';
import { hashRefreshToken } from '../utils/jwt';
import { AppError } from '../utils/AppError';
import { invalidateUserCache } from '../middleware/auth';
import {
  RegisterInput,
  LoginInput,
  ProfileInput,
  ChangePasswordInput,
  registerSchema,
  loginSchema,
  refreshSchema,
  profileSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '../utils/schemas';
import { generateAuthToken, hashAuthToken, AUTH_TOKEN_TTL_MS, AuthTokenType } from '../utils/authToken';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/email';
import {
  generateCsrfToken,
  setAuthCookies,
  clearAuthCookies,
  generateAuthTokens,
  refreshAuthTokens,
  revokeUserSessions,
} from '../utils/token';

/**
 * Helper reutilizável para extrair o Refresh Token priorizando cookies HttpOnly,
 * utilizando o corpo da requisição como fallback.
 */
const getRefreshTokenFromRequest = (req: Request): string | null => {
  const cookieHeader = req.headers.cookie ?? '';
  const cookies = cookieHeader.split(';').map((cookie) => cookie.trim());
  const refreshCookie = cookies.find((cookie) => cookie.startsWith('refreshToken='));

  if (refreshCookie) {
    const cookieToken = decodeURIComponent(refreshCookie.split('=').slice(1).join('=')).trim();
    if (cookieToken) return cookieToken;
  }

  const bodyToken =
    typeof (req.body as { refreshToken?: string } | undefined)?.refreshToken === 'string'
      ? (req.body as { refreshToken?: string }).refreshToken?.trim()
      : '';

  return bodyToken || null;
};

export const registerService = async (req: AuthRequest, res: Response) => {
  const validated = registerSchema.parse(req.body);
  const { name, email, password, currency } = validated as RegisterInput;

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw new AppError('Email já registrado', 409);

  const passwordHash = await hashPassword(password);
  const csrfToken = generateCsrfToken();

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { name, email, passwordHash, currency },
      select: { id: true, name: true, email: true, currency: true, emailVerifiedAt: true },
    });
    const { accessToken, refreshToken } = generateAuthTokens(u.id);
    await tx.refreshToken.create({
      data: {
        userId: u.id,
        token: hashRefreshToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    return { user: u, accessToken, refreshToken };
  });

  setAuthCookies(res, { accessToken: user.accessToken, refreshToken: user.refreshToken, csrfToken });

  // Verificação de e-mail não bloqueia o cadastro: falha de envio só loga.
  try {
    const token = await issueAuthToken(user.user.id, 'EMAIL_VERIFICATION');
    await sendVerificationEmail(user.user.email, user.user.name, token);
  } catch (error) {
    console.error('[auth] Falha ao enviar e-mail de verificação:', error);
  }

  return {
    message: 'Usuário criado com sucesso',
    data: { user: user.user, tokens: { accessToken: user.accessToken }, csrfToken },
  };
};

export const loginService = async (req: AuthRequest, res: Response) => {
  const validated = loginSchema.parse(req.body);
  const { email, password } = validated as LoginInput;

  const user = await prisma.user.findUnique({ where: { email } });
  // Sempre compara com um hash (real ou descartável) e usa a mesma mensagem,
  // para não revelar se o e-mail existe.
  const isPasswordValid = await comparePassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !isPasswordValid) throw new AppError('Credenciais inválidas', 401);

  // Sessões múltiplas: um novo login NÃO derruba os outros dispositivos.
  // Apenas tokens já expirados são limpos oportunisticamente.
  await prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });

  const { accessToken, refreshToken } = generateAuthTokens(user.id);
  const csrfToken = generateCsrfToken();

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  setAuthCookies(res, { accessToken, refreshToken, csrfToken });

  const { passwordHash, ...safeUser } = user;
  return {
    message: 'Login realizado com sucesso',
    data: { user: safeUser, tokens: { accessToken }, csrfToken },
  };
};

export const refreshService = async (req: AuthRequest, res: Response) => {
  const oldRefreshToken =
    getRefreshTokenFromRequest(req) ??
    (refreshSchema.parse(req.body).refreshToken as string | undefined);

  if (!oldRefreshToken) {
    throw new AppError('Refresh token não informado', 401);
  }

  const { accessToken, refreshToken: newRefreshToken } = await refreshAuthTokens(oldRefreshToken);
  const csrfToken = generateCsrfToken();

  setAuthCookies(res, { refreshToken: newRefreshToken, csrfToken });

  return {
    message: 'Tokens renovados com sucesso',
    data: {
      accessToken,
      tokens: { accessToken },
      csrfToken,
    },
  };
};

export const logoutService = async (req: AuthRequest, res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  const refreshToken =
    getRefreshTokenFromRequest(req) ??
    (refreshSchema.parse(req.body).refreshToken as string | undefined);

  if (!refreshToken) {
    throw new AppError('Refresh token não informado', 401);
  }

  const deleted = await prisma.refreshToken.deleteMany({
    where: { token: hashRefreshToken(refreshToken), userId: req.user.userId },
  });

  if (deleted.count === 0) throw new AppError('Sessão não encontrada', 404);

  clearAuthCookies(res);

  return { message: 'Logout realizado com sucesso' };
};

export const logoutAllService = async (req: AuthRequest, res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  await revokeUserSessions(req.user.userId);

  clearAuthCookies(res);

  return { message: 'Logout de todas as sessões realizado com sucesso' };
};

export const getProfileService = async (req: AuthRequest, _res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { id: true, name: true, email: true, currency: true, darkMode: true, emailVerifiedAt: true, createdAt: true },
  });

  if (!user) throw new AppError('Usuário não encontrado', 404);

  return { message: 'Perfil carregado', data: user };
};

export const updateProfileService = async (req: AuthRequest, _res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  const validated = profileSchema.parse(req.body);
  try {
    const user = await prisma.user.update({
      where: { id: req.user.userId },
      data: validated as ProfileInput,
    });

    invalidateUserCache(req.user.userId);
    const { passwordHash, ...safeUser } = user;

    return { message: 'Perfil atualizado', data: safeUser };
  } catch (error: any) {
    if (error.code === 'P2002') throw new AppError('Este e-mail já está em uso', 409);
    throw error;
  }
};

export const changePasswordService = async (req: AuthRequest, res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  const validated = changePasswordSchema.parse(req.body);
  const { currentPassword, newPassword } = validated as ChangePasswordInput;

  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) throw new AppError('Usuário não encontrado', 404);

  const isPasswordValid = await comparePassword(currentPassword, user.passwordHash);
  if (!isPasswordValid) throw new AppError('Senha atual incorreta', 401);

  const newPasswordHash = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: req.user.userId },
    data: { passwordHash: newPasswordHash },
  });

  invalidateUserCache(req.user.userId);
  await revokeUserSessions(req.user.userId);
  clearAuthCookies(res);

  return { message: 'Senha alterada com sucesso. Faça login novamente.' };
};

export const deleteAccountService = async (req: AuthRequest, res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);

  const userId = req.user.userId;

  // Revoga todas as sessões (refresh tokens) do usuário
  await revokeUserSessions(userId);

  // Invalida o cache de usuário para forçar re-autenticação na próxima requisição
  invalidateUserCache(userId);

  // Exclui o usuário. O Prisma aplica ON DELETE CASCADE em:
  // refresh_tokens, categories, transactions e budgets, removendo
  // todos os dados pessoais associados (conforme LGPD).
  await prisma.user.delete({
    where: { id: userId },
  });
  clearAuthCookies(res);

  return {
    message:
      'Conta excluída com sucesso. Todos os dados pessoais foram removidos de forma irreversível conforme LGPD.',
  };
};

/**
 * Emite um token de uso único (verificação/reset). Invalida os anteriores
 * não usados do mesmo tipo e guarda só o hash SHA-256 no banco.
 */
export const issueAuthToken = async (userId: string, type: AuthTokenType): Promise<string> => {
  const token = generateAuthToken();
  await prisma.authToken.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.authToken.create({
    data: {
      userId,
      type,
      tokenHash: hashAuthToken(token),
      expiresAt: new Date(Date.now() + AUTH_TOKEN_TTL_MS[type]),
    },
  });
  return token;
};

/** Valida e consome um token; retorna o userId ou lança AppError 400. */
export const consumeAuthToken = async (token: string, type: AuthTokenType): Promise<string> => {
  const record = await prisma.authToken.findUnique({ where: { tokenHash: hashAuthToken(token) } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError('Link inválido ou expirado. Solicite um novo.', 400);
  }
  await prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  return record.userId;
};

export const forgotPasswordService = async (req: AuthRequest, _res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body) as ForgotPasswordInput;
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    try {
      const token = await issueAuthToken(user.id, 'PASSWORD_RESET');
      await sendPasswordResetEmail(user.email, user.name, token);
    } catch (error) {
      console.error('[auth] Falha ao enviar e-mail de recuperação:', error);
    }
  }
  // Resposta sempre igual, exista a conta ou não (anti-enumeração).
  return { message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.' };
};

export const resetPasswordService = async (req: AuthRequest, res: Response) => {
  const { token, password } = resetPasswordSchema.parse(req.body) as ResetPasswordInput;
  const userId = await consumeAuthToken(token, 'PASSWORD_RESET');
  const passwordHash = await hashPassword(password);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  invalidateUserCache(userId);
  await revokeUserSessions(userId);
  clearAuthCookies(res);
  return { message: 'Senha redefinida com sucesso. Faça login novamente.' };
};

export const verifyEmailService = async (req: AuthRequest, _res: Response) => {
  const { token } = verifyEmailSchema.parse(req.body) as VerifyEmailInput;
  const userId = await consumeAuthToken(token, 'EMAIL_VERIFICATION');
  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  invalidateUserCache(userId);
  return { message: 'E-mail verificado com sucesso.' };
};

export const resendVerificationService = async (req: AuthRequest, _res: Response) => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  if (user.emailVerifiedAt) return { message: 'E-mail já verificado.' };
  const token = await issueAuthToken(user.id, 'EMAIL_VERIFICATION');
  await sendVerificationEmail(user.email, user.name, token);
  return { message: 'E-mail de verificação reenviado.' };
};
