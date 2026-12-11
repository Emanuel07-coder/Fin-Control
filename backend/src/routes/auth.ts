import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  getProfile,
  updateProfile,
  changePassword,
  deleteAccount,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  mfaStatus,
  mfaSetup,
  mfaConfirm,
  mfaDisable,
} from '../controllers/auth.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { rlsAuthMode } from '../middleware/rlsAuthMode';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Muitas tentativas. Aguarde 1 minuto', details: [] },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

// Limite mais apertado para endpoints que disparam e-mail (anti-spam).
const emailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos', details: [] },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

// ✅ Aplique o asyncHandler em todas as rotas async
router.post('/register', rlsAuthMode, authLimiter, asyncHandler(register));
router.post('/login', rlsAuthMode, authLimiter, asyncHandler(login));
router.post('/refresh', rlsAuthMode, authLimiter, asyncHandler(refresh));
router.post('/forgot-password', rlsAuthMode, emailLimiter, asyncHandler(forgotPassword));
router.post('/reset-password', rlsAuthMode, authLimiter, asyncHandler(resetPassword));
router.post('/verify-email', rlsAuthMode, authLimiter, asyncHandler(verifyEmail));
router.post('/resend-verification', authenticateToken, emailLimiter, asyncHandler(resendVerification));
router.post('/logout', authenticateToken, asyncHandler(logout));
router.post('/logout-all', authenticateToken, asyncHandler(logoutAll));

router.get('/profile', authenticateToken, asyncHandler(getProfile));
router.put('/profile', authenticateToken, asyncHandler(updateProfile));
router.post('/change-password', authenticateToken, asyncHandler(changePassword));
router.delete('/me', authenticateToken, asyncHandler(deleteAccount));

// MFA TOTP opcional (setup/confirm/disable exigem reautenticação no serviço)
router.get('/mfa/status', authenticateToken, asyncHandler(mfaStatus));
router.post('/mfa/setup', authenticateToken, authLimiter, asyncHandler(mfaSetup));
router.post('/mfa/confirm', authenticateToken, authLimiter, asyncHandler(mfaConfirm));
router.post('/mfa/disable', authenticateToken, authLimiter, asyncHandler(mfaDisable));

export default router;
