import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { requireVerifiedEmail } from '../middleware/requireVerifiedEmail';
import { validateBody } from '../middleware/validate';
import { budgetSchema, budgetUpdateSchema } from '../utils/schemas';
import {
  getBudgets,
  upsertBudget,
  getBudget,
  updateBudget,
  deleteBudget,
} from '../controllers/budget.controller';

const router = Router();
// Leitura livre; escrita exige e-mail verificado (403 EMAIL_NOT_VERIFIED).
router.use(authenticateToken, requireVerifiedEmail);
router.get('/', asyncHandler(getBudgets));
router.get('/:id', asyncHandler(getBudget));
router.post('/', validateBody(budgetSchema), asyncHandler(upsertBudget));
router.put('/:id', validateBody(budgetUpdateSchema), asyncHandler(updateBudget));
router.delete('/:id', asyncHandler(deleteBudget));

export default router;
