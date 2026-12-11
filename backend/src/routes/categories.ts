import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticateToken } from '../middleware/auth';
import { requireVerifiedEmail } from '../middleware/requireVerifiedEmail';
import { validateBody } from '../middleware/validate';
import { categorySchema, categoryUpdateSchema } from '../utils/schemas';
import {
  getCategories,
  createCategory,
  getCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/category.controller';

const router = Router();
// Leitura livre; escrita exige e-mail verificado (403 EMAIL_NOT_VERIFIED).
router.use(authenticateToken, requireVerifiedEmail);
router.get('/', asyncHandler(getCategories));
router.get('/:id', asyncHandler(getCategory));
router.post('/', validateBody(categorySchema), asyncHandler(createCategory));
router.put('/:id', validateBody(categoryUpdateSchema), asyncHandler(updateCategory));
router.delete('/:id', asyncHandler(deleteCategory));

export default router;
