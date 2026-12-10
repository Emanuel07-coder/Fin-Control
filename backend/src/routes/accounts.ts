import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { accountSchema, accountUpdateSchema, transferSchema } from '../utils/schemas';
import {
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  createTransfer,
} from '../controllers/account.controller';

const router = Router();
router.use(authenticateToken);
router.get('/', asyncHandler(getAccounts));
router.post('/', validateBody(accountSchema), asyncHandler(createAccount));
router.post('/transfer', validateBody(transferSchema), asyncHandler(createTransfer));
router.put('/:id', validateBody(accountUpdateSchema), asyncHandler(updateAccount));
router.delete('/:id', asyncHandler(deleteAccount));

export default router;
