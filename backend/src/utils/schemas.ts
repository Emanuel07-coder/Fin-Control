import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100),
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').max(72, 'Senha deve ter no máximo 72 caracteres'),
  currency: z.enum(['BRL', 'USD', 'EUR']).default('BRL'),
  acceptedTerms: z.literal(true, { message: 'É necessário aceitar os Termos de Uso e a Política de Privacidade' }).optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(8),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const logoutSchema = refreshSchema;

export const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  currency: z.enum(['BRL', 'USD', 'EUR']).optional(),
  darkMode: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8, 'Nova senha deve ter pelo menos 8 caracteres').max(72),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nome da categoria deve ter pelo menos 2 caracteres').max(60),
  color: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, 'Cor deve estar em formato HEX'),
  icon: z.string().trim().min(1, 'Ícone requerido').max(50),
});

export const categoryUpdateSchema = categorySchema.partial();

export const transactionSchema = z.object({
  categoryId: z.string().min(1),
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: z.number().int().positive('Valor deve ser inteiro positivo em centavos').max(2_147_483_647),
  description: z.string().max(255).optional(),
  date: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida'),
  recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).default('NONE'),
});

export const transactionUpdateSchema = transactionSchema.partial();

export const budgetSchema = z.object({
  categoryId: z.string().min(1),
  amount: z.number().int().positive('Valor deve ser inteiro positivo em centavos').max(2_147_483_647),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês deve estar no formato YYYY-MM'),
});

export const budgetUpdateSchema = budgetSchema.partial();

// Schema para paginação de categorias
export const categoryFiltersSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

// Schema para filtros de transações
export const transactionFiltersSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export const dateRangeSchema = z.object({
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data inicial inválida').optional(),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data final inválida').optional(),
}).refine((v) => !v.startDate || !v.endDate || Date.parse(v.startDate) <= Date.parse(v.endDate), {
  message: 'Data inicial deve ser anterior à data final',
});
export const dashboardQuerySchema = dateRangeSchema;
export const exportQuerySchema = z.object({
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data inicial inválida').optional(),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data final inválida').optional(),
  format: z.enum(['csv', 'pdf']).default('csv'),
}).refine((v) => !v.startDate || !v.endDate || Date.parse(v.startDate) <= Date.parse(v.endDate), {
  message: 'Data inicial deve ser anterior à data final',
});

export type CategoryFilters = z.infer<typeof categoryFiltersSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type TransactionInput = z.infer<typeof transactionSchema>;
export type TransactionUpdateInput = z.infer<typeof transactionUpdateSchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;
export type BudgetUpdateInput = z.infer<typeof budgetUpdateSchema>;

// Schema para filtros de exportação (igual transactionFilters)
export const exportFiltersSchema = transactionFiltersSchema;

export type ExportFilters = z.infer<typeof exportFiltersSchema>;

