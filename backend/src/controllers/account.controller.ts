import { Response } from 'express';
import { AuthRequest } from '../types/express';
import { AppError } from '../utils/AppError';
import {
  getAccountsService,
  createAccountService,
  updateAccountService,
  deleteAccountService,
  createTransferService,
} from '../services/account.service';

const requireUser = (req: AuthRequest): string => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Usuário não autenticado', 401);
  return userId;
};

export const getAccounts = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await getAccountsService(requireUser(req));
  res.status(200).json({ message: 'Contas carregadas', data: result.accounts });
};

export const createAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await createAccountService(requireUser(req), req.body);
  res.status(result.statusCode).json({ message: 'Conta criada com sucesso', data: result.account });
};

export const updateAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await updateAccountService(requireUser(req), String(req.params.id), req.body);
  res.status(200).json({ message: 'Conta atualizada com sucesso', data: result.account });
};

export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  await deleteAccountService(requireUser(req), String(req.params.id));
  res.status(200).json({ message: 'Conta excluída com sucesso' });
};

export const createTransfer = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await createTransferService(requireUser(req), req.body);
  res.status(result.statusCode).json({ message: 'Transferência realizada', data: result.transfer });
};
