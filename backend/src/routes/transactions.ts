import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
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
router.use(authenticateToken);
router.get('/', asyncHandler(getTransactions));
router.get('/:id', asyncHandler(getTransaction));
router.post('/', validateBody(transactionSchema), asyncHandler(createTransaction));
router.post('/batch', validateBody(transactionBatchSchema), asyncHandler(createTransactionsBatch));
router.put('/:id', validateBody(transactionUpdateSchema), asyncHandler(updateTransaction));
router.delete('/:id', asyncHandler(deleteTransaction));

export default router;
