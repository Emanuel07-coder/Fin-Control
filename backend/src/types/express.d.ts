import { Request } from 'express';

// Extensão do Request do Express com os campos injetados pelos middlewares
// de autenticação e observabilidade. Centralizada aqui para evitar
// redefinições duplicadas em services/controllers.
declare module 'express-serve-static-core' {
  interface Request {
    user?: { userId: string; emailVerifiedAt?: Date | null };
    requestId?: string;
  }
}

export type AuthRequest = Request;
