/**
 * Normalização canônica de e-mail: trim + lowercase.
 * Usada em register/login/forgot e em qualquer chave por e-mail
 * (trava de login, limite de forgot), para que " Ana@X.com " e
 * "ana@x.com" sejam a mesma conta.
 */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
