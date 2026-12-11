import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { requireVerifiedEmail } from '../middleware/requireVerifiedEmail';
import { validateBody } from '../middleware/validate';
import { transactionSchema, transactionUpdateSchema, transactionBatchSchema } from '../utils/schemas';
import {
  getTransactions,
  createTransaction,
  getTransaction,
  updateTransaction,
  deleteTransaction,
  createTransactionsBatch,
} from '../controllers/transaction.controller';

const router = Router();
// Leitura livre; escrita exige e-mail verificado (403 EMAIL_NOT_VERIFIED).
router.use(authenticateToken, requireVerifiedEmail);
router.get('/', asyncHandler(getTransactions));
router.get('/:id', asyncHandler(getTransaction));
router.post('/', validateBody(transactionSchema), asyncHandler(createTransaction));
router.post('/batch', validateBody(transactionBatchSchema), asyncHandler(createTransactionsBatch));
router.put('/:id', validateBody(transactionUpdateSchema), asyncHandler(updateTransaction));
router.delete('/:id', asyncHandler(deleteTransaction));

export default router;
