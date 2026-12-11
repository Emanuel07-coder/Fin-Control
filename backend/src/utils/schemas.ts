import { z } from 'zod';
import { normalizeEmail } from './emailAddress';

/** E-mail sempre normalizado (trim + lowercase) antes de validar/buscar. */
export const emailSchema = z
  .string()
  .transform((value) => normalizeEmail(value))
  .pipe(z.string().email('Email inválido').max(254));

export const registerSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100),
  email: emailSchema,
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').max(72, 'Senha deve ter no máximo 72 caracteres'),
  currency: z.enum(['BRL', 'USD', 'EUR']).default('BRL'),
  acceptedTerms: z.literal(true, { message: 'É necessário aceitar os Termos de Uso e a Política de Privacidade' }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8),
  totpCode: z.string().trim().regex(/^\d{6}$/, 'Código MFA deve ter 6 dígitos').optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token é obrigatório'),
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').max(72),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'Token é obrigatório'),
});

/** Reautenticação: senha atual no corpo (excluir conta/exportar/MFA). */
export const currentPasswordSchema = z.object({
  password: z.string().min(1).max(72).optional(),
});

export const mfaSetupSchema = currentPasswordSchema;

export const mfaConfirmSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Código MFA deve ter 6 dígitos'),
});

export const mfaDisableSchema = z.object({
  password: z.string().min(1).max(72).optional(),
  code: z.string().trim().regex(/^\d{6}$/, 'Código MFA deve ter 6 dígitos'),
});

/** Exportação via POST: senha atual + filtros no corpo (nada sensível na URL). */
export const exportRequestSchema = z.object({
  password: z.string().min(1).max(72).optional(),
  format: z.enum(['csv', 'pdf']).default('csv'),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data inicial inválida').optional(),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Data final inválida').optional(),
}).refine((v) => !v.startDate || !v.endDate || Date.parse(v.startDate) <= Date.parse(v.endDate), {
  message: 'Data inicial deve ser anterior à data final',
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
  type: z.enum(['INCOME', 'EXPENSE', 'BOTH']).default('EXPENSE'),
});

export const categoryUpdateSchema = categorySchema.partial();

export const transactionSchema = z.object({
  categoryId: z.string().min(1),
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: z.number().int().positive('Valor deve ser inteiro positivo em centavos').max(2_147_483_647),
  description: z.string().max(255).optional(),
  date: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida'),
  recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).default('NONE'),
  accountId: z.string().min(1).nullable().optional(),
});

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Nome da conta é obrigatório').max(60),
  initialBalance: z.number().int().min(-2_147_483_647).max(2_147_483_647).default(0),
});

export const accountUpdateSchema = accountSchema.partial();

export const transferSchema = z.object({
  fromAccountId: z.string().min(1),
  toAccountId: z.string().min(1),
  amount: z.number().int().positive('Valor deve ser inteiro positivo em centavos').max(2_147_483_647),
  date: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida'),
  description: z.string().max(255).optional(),
}).refine((v) => v.fromAccountId !== v.toAccountId, {
  message: 'Conta de origem e destino devem ser diferentes',
});

export const transactionUpdateSchema = transactionSchema.partial();

export const transactionBatchSchema = z.object({
  accountId: z.string().min(1).nullable().optional(),
  transactions: z.array(z.object({
    categoryId: z.string().min(1),
    type: z.enum(['INCOME', 'EXPENSE']),
    amount: z.number().int().positive().max(2_147_483_647),
    description: z.string().max(255).optional(),
    date: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida'),
  })).min(1).max(200),
});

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

export type CategoryFilters = z.infer<typeof categoryFiltersSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type CurrentPasswordInput = z.infer<typeof currentPasswordSchema>;
export type MfaConfirmInput = z.infer<typeof mfaConfirmSchema>;
export type MfaDisableInput = z.infer<typeof mfaDisableSchema>;
export type ExportRequestInput = z.infer<typeof exportRequestSchema>;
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
export type AccountInput = z.infer<typeof accountSchema>;
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;
export type TransferInput = z.infer<typeof transferSchema>;
export type TransactionBatchInput = z.infer<typeof transactionBatchSchema>;

// Schema para filtros de exportação (igual transactionFilters)
export const exportFiltersSchema = transactionFiltersSchema;

export type ExportFilters = z.infer<typeof exportFiltersSchema>;

