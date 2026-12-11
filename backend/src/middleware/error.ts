import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';
import { captureException } from '../utils/sentry';

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction): void => {
  // Log estruturado sem PII: nada de corpo/headers/query; em erro inesperado
  // só o nome da classe e o código (a mensagem pode conter dado do banco).
  const prismaCode = (err as { code?: string }).code;
  if (process.env.NODE_ENV !== 'test') {
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'http_error',
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        status: err instanceof AppError ? err.statusCode : err instanceof ZodError ? 400 : 500,
        errorName: err.name,
        ...(err instanceof AppError && err.code ? { code: err.code } : {}),
        ...(prismaCode ? { prismaCode } : {}),
      }),
    );
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.details ?? {}),
      ...(req.requestId ? { requestId: req.requestId } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Erro de validação nos dados enviados',
      details: err.issues.map(i => ({
        path: i.path.join('.'),
        message: i.message
      })),
      ...(req.requestId ? { requestId: req.requestId } : {}),
    });
    return;
  }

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

  // Só erro inesperado (500) vai ao Sentry, se configurado; AppError,
  // validação e erros conhecidos do Prisma são fluxo esperado.
  captureException(err, { requestId: req.requestId, method: req.method, path: req.path, status: 500 });

  res.status(500).json({
    error: 'Ocorreu um erro interno no servidor. Tente novamente mais tarde.',
    ...(req.requestId ? { requestId: req.requestId } : {}),
  });
};
