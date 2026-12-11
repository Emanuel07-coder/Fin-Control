import { Response } from 'express';
import { AuthRequest } from '../types/express';
import prisma from '../config/database';
import { AppError } from '../utils/AppError';
import { assertCurrentPassword } from '../utils/reauth';
import { mfaSetupSchema, mfaConfirmSchema, mfaDisableSchema } from '../utils/schemas';
import {
  generateTotpSecret,
  buildOtpauthUri,
  encryptTotpSecret,
  decryptTotpSecret,
  verifyTotpCode,
} from '../utils/totp';

/**
 * MFA TOTP opcional.
 * Fluxo: POST /auth/mfa/setup {password} -> { secret, otpauthUri }
 *        POST /auth/mfa/confirm {code}   -> ativa (totpEnabledAt)
 *        login passa a exigir totpCode (ver loginService)
 *        POST /auth/mfa/disable {password, code} -> desativa e limpa o segredo
 * O segredo fica gravado cifrado (AES-256-GCM) desde o setup; enquanto
 * totpEnabledAt é null ele está apenas pendente e não afeta o login.
 * Um novo setup substitui um segredo pendente; com MFA já ativo, é preciso
 * desativar antes (evita troca silenciosa do segundo fator).
 */

const requireUserId = (req: AuthRequest): string => {
  if (!req.user) throw new AppError('Usuário não autenticado', 401);
  return req.user.userId;
};

export const mfaStatusService = async (req: AuthRequest, _res: Response) => {
  const userId = requireUserId(req);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpEnabledAt: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  return { message: 'Status do MFA', data: { mfaEnabled: Boolean(user.totpEnabledAt) } };
};

export const mfaSetupService = async (req: AuthRequest, _res: Response) => {
  const userId = requireUserId(req);
  const { password } = mfaSetupSchema.parse(req.body ?? {});
  await assertCurrentPassword(userId, password);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, totpEnabledAt: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  if (user.totpEnabledAt) {
    throw new AppError('MFA já está ativo. Desative antes de configurar novamente.', 409, 'MFA_ALREADY_ENABLED');
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: userId },
    data: { totpSecretEncrypted: encryptTotpSecret(secret), totpLastUsedCounter: null },
  });

  return {
    message: 'Escaneie o QR code no app autenticador e confirme com um código.',
    data: { secret, otpauthUri: buildOtpauthUri(user.email, secret) },
  };
};

export const mfaConfirmService = async (req: AuthRequest, _res: Response) => {
  const userId = requireUserId(req);
  const { code } = mfaConfirmSchema.parse(req.body ?? {});

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpSecretEncrypted: true, totpEnabledAt: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  if (user.totpEnabledAt) {
    throw new AppError('MFA já está ativo.', 409, 'MFA_ALREADY_ENABLED');
  }
  if (!user.totpSecretEncrypted) {
    throw new AppError('Nenhuma configuração de MFA pendente. Inicie pelo setup.', 400, 'MFA_NOT_PENDING');
  }

  const acceptedCounter = verifyTotpCode(decryptTotpSecret(user.totpSecretEncrypted), code);
  if (acceptedCounter === null) {
    throw new AppError('Código de autenticação inválido.', 401, 'MFA_INVALID');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { totpEnabledAt: new Date(), totpLastUsedCounter: acceptedCounter },
  });
  return { message: 'MFA ativado com sucesso.', data: { mfaEnabled: true } };
};

export const mfaDisableService = async (req: AuthRequest, _res: Response) => {
  const userId = requireUserId(req);
  const { password, code } = mfaDisableSchema.parse(req.body ?? {});
  await assertCurrentPassword(userId, password);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpSecretEncrypted: true, totpEnabledAt: true, totpLastUsedCounter: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  if (!user.totpEnabledAt || !user.totpSecretEncrypted) {
    throw new AppError('MFA não está ativo.', 400, 'MFA_NOT_ENABLED');
  }

  const acceptedCounter = verifyTotpCode(decryptTotpSecret(user.totpSecretEncrypted), code, {
    lastUsedCounter: user.totpLastUsedCounter,
  });
  if (acceptedCounter === null) {
    throw new AppError('Código de autenticação inválido.', 401, 'MFA_INVALID');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { totpSecretEncrypted: null, totpEnabledAt: null, totpLastUsedCounter: null },
  });
  return { message: 'MFA desativado com sucesso.', data: { mfaEnabled: false } };
};
