import { Response } from 'express';
import { AuthRequest } from '../types/express';
import {
  registerService,
  loginService,
  refreshService,
  logoutService,
  logoutAllService,
  getProfileService,
  updateProfileService,
  changePasswordService,
  deleteAccountService,
  forgotPasswordService,
  resetPasswordService,
  verifyEmailService,
  resendVerificationService,
} from '../services/auth.service';
import {
  mfaStatusService,
  mfaSetupService,
  mfaConfirmService,
  mfaDisableService,
} from '../services/mfa.service';

export const register = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await registerService(req, res);
  res.status(201).json(result);
};

export const login = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await loginService(req, res);
  res.status(200).json(result);
};

export const refresh = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await refreshService(req, res);
  res.status(200).json(result);
};

export const logout = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await logoutService(req, res);
  res.status(200).json(result);
};

export const logoutAll = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await logoutAllService(req, res);
  res.status(200).json(result);
};

export const getProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await getProfileService(req, res);
  res.status(200).json(result);
};

export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await updateProfileService(req, res);
  res.status(200).json(result);
};

export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await changePasswordService(req, res);
  res.status(200).json(result);
};

export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await deleteAccountService(req, res);
  res.status(200).json(result);
};
export const forgotPassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await forgotPasswordService(req, res);
  res.status(200).json(result);
};

export const resetPassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await resetPasswordService(req, res);
  res.status(200).json(result);
};

export const verifyEmail = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await verifyEmailService(req, res);
  res.status(200).json(result);
};

export const resendVerification = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await resendVerificationService(req, res);
  res.status(200).json(result);
};

export const mfaStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await mfaStatusService(req, res);
  res.status(200).json(result);
};

export const mfaSetup = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await mfaSetupService(req, res);
  res.status(200).json(result);
};

export const mfaConfirm = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await mfaConfirmService(req, res);
  res.status(200).json(result);
};

export const mfaDisable = async (req: AuthRequest, res: Response): Promise<void> => {
  const result = await mfaDisableService(req, res);
  res.status(200).json(result);
};
