import { Request, Response } from 'express';
import { AuthRequest } from '../types/express';
import prisma, { withRlsTransaction } from '../config/database';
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
  currentPasswordSchema,
} from '../utils/schemas';
import { normalizeEmail } from '../utils/emailAddress';
import {
  reserveLoginAttempt,
  recordLoginFailure,
  recordLoginSuccess,
  tryConsumeForgotPassword,
} from '../utils/antiAbuse';
import { decryptTotpSecret, verifyTotpCode } from '../utils/totp';
import { assertCurrentPassword } from '../utils/reauth';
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

/** Remove segredos do usuário e expõe só mfaEnabled para o frontend. */
export const toSafeUser = <T extends Record<string, unknown>>(user: T) => {
  const {
    passwordHash: _passwordHash,
    totpSecretEncrypted: _totpSecretEncrypted,
    totpLastUsedCounter: _totpLastUsedCounter,
    totpEnabledAt,
    ...rest
  } = user as Record<string, unknown>;
  return { ...rest, mfaEnabled: Boolean(totpEnabledAt) };
};

export const registerService = async (req: AuthRequest, res: Response) => {
  const validated = registerSchema.parse(req.body);
  const { name, password, currency } = validated as RegisterInput;
  const email = normalizeEmail((validated as RegisterInput).email);

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw new AppError('Email já registrado', 409);

  const passwordHash = await hashPassword(password);
  const csrfToken = generateCsrfToken();

  const user = await withRlsTransaction(async (tx) => {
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
  const { password, totpCode } = validated as LoginInput;
  const email = normalizeEmail((validated as LoginInput).email);
  // Trava progressiva por conta (além do rate limit por IP): vale também
  // para e-mail inexistente, para não virar oráculo de enumeração. A
  // tentativa é reservada atomicamente antes de comparar a senha, para
  // uma rajada paralela não passar inteira antes de a trava fechar.
  const reservation = await reserveLoginAttempt(email);
  if (reservation.retryAfterSeconds !== null) {
    throw new AppError(
      'Muitas tentativas de login. Aguarde alguns instantes e tente novamente.',
      429,
      'LOGIN_LOCKED',
      { retryAfterSeconds: reservation.retryAfterSeconds },
    );
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    // Sempre compara com um hash (real ou descartável) e usa a mesma mensagem,
    // para não revelar se o e-mail existe.
    const isPasswordValid = await comparePassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !isPasswordValid) {
      await recordLoginFailure(email);
      throw new AppError('Credenciais inválidas', 401);
    }

    // MFA TOTP opcional: senha certa + MFA ativo sem código -> desafio
    // (401 MFA_REQUIRED, sem sessão e sem contar como falha de senha).
    // O frontend pede o código e repete o login com totpCode.
    if (user.totpEnabledAt && user.totpSecretEncrypted) {
      if (!totpCode) {
        throw new AppError(
          'Informe o código de autenticação em duas etapas.',
          401,
          'MFA_REQUIRED',
        );
      }
      let acceptedCounter: number | null = null;
      try {
        acceptedCounter = verifyTotpCode(decryptTotpSecret(user.totpSecretEncrypted), totpCode, {
          lastUsedCounter: user.totpLastUsedCounter,
        });
      } catch {
        acceptedCounter = null;
      }
      if (acceptedCounter === null) {
        await recordLoginFailure(email);
        throw new AppError('Código de autenticação inválido.', 401, 'MFA_INVALID');
      }
      // Anti-replay: o mesmo código (contador) não entra duas vezes.
      await prisma.user.update({
        where: { id: user.id },
        data: { totpLastUsedCounter: acceptedCounter },
      });
    }

    await recordLoginSuccess(email);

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

    const safeUser = toSafeUser(user);
    return {
      message: 'Login realizado com sucesso',
      data: { user: safeUser, tokens: { accessToken }, csrfToken },
    };
  } finally {
    await reservation.release();
  }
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
    select: { id: true, name: true, email: true, currency: true, darkMode: true, emailVerifiedAt: true, totpEnabledAt: true, createdAt: true },
  });

  if (!user) throw new AppError('Usuário não encontrado', 404);

  return { message: 'Perfil carregado', data: toSafeUser(user) };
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
    const safeUser = toSafeUser(user);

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

  // Ação irreversível: exige a senha atual no corpo { password }.
  const { password } = currentPasswordSchema.parse(req.body ?? {});
  await assertCurrentPassword(req.user.userId, password);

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
 * Invalidação + criação na mesma transação.
 */
export const issueAuthToken = async (userId: string, type: AuthTokenType): Promise<string> => {
  const token = generateAuthToken();
  await withRlsTransaction(async (tx) => {
    await tx.authToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.authToken.create({
      data: {
        userId,
        type,
        tokenHash: hashAuthToken(token),
        expiresAt: new Date(Date.now() + AUTH_TOKEN_TTL_MS[type]),
      },
    });
  });
  return token;
};

/**
 * Valida e consome um token de forma atômica: o consumo é um UPDATE
 * condicional (usedAt IS NULL) dentro da mesma transação da ação
 * (trocar senha/marcar verificado). Duas requisições simultâneas com o
 * mesmo link: só uma vê count=1; a outra recebe o erro de link inválido
 * e a ação dela sofre rollback. Retorna o userId.
 */
export const consumeAuthToken = async (
  token: string,
  type: AuthTokenType,
  action?: (tx: Parameters<Parameters<typeof withRlsTransaction>[0]>[0], userId: string) => Promise<void>,
): Promise<string> => {
  const record = await prisma.authToken.findUnique({ where: { tokenHash: hashAuthToken(token) } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError('Link inválido ou expirado. Solicite um novo.', 400);
  }
  await withRlsTransaction(async (tx) => {
    const consumed = await tx.authToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new AppError('Link inválido ou expirado. Solicite um novo.', 400);
    }
    if (action) await action(tx, record.userId);
  });
  return record.userId;
};

export const forgotPasswordService = async (req: AuthRequest, _res: Response) => {
  const parsed = forgotPasswordSchema.parse(req.body) as ForgotPasswordInput;
  const email = normalizeEmail(parsed.email);
  // Limite por e-mail (3/hora): acima disso não envia nada, mas a resposta
  // continua a mesma mensagem genérica (anti-enumeração e anti-spam).
  const withinLimit = await tryConsumeForgotPassword(email);
  const user = withinLimit ? await prisma.user.findUnique({ where: { email } }) : null;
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
  // Hash fora da transação (bcrypt é lento; não segurar a transação aberta).
  const passwordHash = await hashPassword(password);
  const userId = await consumeAuthToken(token, 'PASSWORD_RESET', async (tx, uid) => {
    await tx.user.update({ where: { id: uid }, data: { passwordHash } });
    // Revoga as sessões na mesma transação do consumo do token.
    await tx.refreshToken.deleteMany({ where: { userId: uid } });
  });
  invalidateUserCache(userId);
  clearAuthCookies(res);
  return { message: 'Senha redefinida com sucesso. Faça login novamente.' };
};

export const verifyEmailService = async (req: AuthRequest, _res: Response) => {
  const { token } = verifyEmailSchema.parse(req.body) as VerifyEmailInput;
  const userId = await consumeAuthToken(token, 'EMAIL_VERIFICATION', async (tx, uid) => {
    await tx.user.update({ where: { id: uid }, data: { emailVerifiedAt: new Date() } });
  });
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
