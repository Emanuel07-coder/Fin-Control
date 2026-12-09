import { AppError } from '../utils/AppError';

export const validateEnv = (): void => {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!process.env.JWT_ACCESS_SECRET && !process.env.JWT_SECRET) {
    missing.push('JWT_ACCESS_SECRET (ou JWT_SECRET legado)');
  }
  if (!process.env.JWT_REFRESH_SECRET) missing.push('JWT_REFRESH_SECRET');
  if (missing.length > 0) {
    throw new AppError(
      `Variáveis de ambiente obrigatórias não configuradas: ${missing.join(', ')}. Defina-as no .env antes de iniciar o servidor.`,
      500
    );
  }
};

export const getRequiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new AppError(`Variável de ambiente obrigatória não definida: ${key}`, 500);
  return value;
};
