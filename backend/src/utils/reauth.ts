import prisma from '../config/database';
import { AppError } from './AppError';
import { comparePassword } from './password';

/**
 * Reautenticação para ações sensíveis (excluir conta, exportar dados,
 * gerenciar MFA): exige a senha atual no corpo da requisição.
 * Ausente ou incorreta -> 401 com code REAUTH_REQUIRED, para o frontend
 * pedir a senha e repetir a chamada.
 */
export const assertCurrentPassword = async (
  userId: string,
  password: unknown,
): Promise<void> => {
  if (typeof password !== 'string' || password.length === 0) {
    throw new AppError(
      'Confirme sua senha atual para continuar.',
      401,
      'REAUTH_REQUIRED',
    );
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) throw new AppError('Usuário não encontrado', 404);
  const valid = await comparePassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Senha atual incorreta.', 401, 'REAUTH_REQUIRED');
  }
};
