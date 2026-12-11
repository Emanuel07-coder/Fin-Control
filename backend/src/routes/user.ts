import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { exportTransactions, exportUserData, getMe } from '../controllers/user.controller';

const router = Router();

// Este middleware garante que TODAS as rotas abaixo exijam token
router.use(authenticateToken);

router.get('/me', asyncHandler(getMe));

// Exportações são POST com reautenticação (senha atual no corpo), para a
// senha nunca viajar na URL e um token roubado não bastar para baixar tudo.
// POST /export     { password, format?: 'csv'|'pdf', startDate?, endDate? }
// POST /me/export  { password }  (LGPD - Direito à Portabilidade)
// Não exigem e-mail verificado: o usuário sempre pode levar os próprios dados.
router.post('/export', asyncHandler(exportTransactions));
router.post('/me/export', asyncHandler(exportUserData));

export default router;
