import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction): void => {
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.path}: ${err.message}`);

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Erro de validação nos dados enviados',
      details: err.issues.map(i => ({ 
        path: i.path.join('.'), 
        message: i.message 
      })),
    });
    return;
  }

  const prismaCode = (err as { code?: string }).code;
  if (prismaCode === 'P2002') {
    res.status(409).json({ error: 'Registro duplicado: já existe um item com esses dados.' });
    return;
  }
  if (prismaCode === 'P2003') {
    res.status(409).json({ error: 'Operação bloqueada porque o registro está em uso.' });
    return;
  }
  if (prismaCode === 'P2025') {
    res.status(404).json({ error: 'Registro não encontrado.' });
    return;
  }

  res.status(500).json({ error: 'Ocorreu um erro interno no servidor. Tente novamente mais tarde.' });
};
