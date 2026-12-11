import crypto from 'node:crypto';

export type AuthTokenType = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export const AUTH_TOKEN_TTL_MS: Record<AuthTokenType, number> = {
  EMAIL_VERIFICATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
};

/** Token puro (vai só no link do e-mail); o banco guarda apenas o hash. */
export const generateAuthToken = (): string => crypto.randomBytes(32).toString('hex');

export const hashAuthToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');
