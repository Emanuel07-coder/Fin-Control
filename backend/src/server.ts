import 'dotenv/config';
import { validateEnv } from './config/env';
import app from './utils/app';
import prisma from './config/database';
import { captureException } from './utils/sentry';

// Valida variáveis obrigatórias antes de conectar ao banco / iniciar o servidor
validateEnv();

// Erros fora do ciclo de requisição: reporta (se Sentry configurado) e
// mantém o comportamento padrão de encerrar em exceção não tratada.
process.on('unhandledRejection', (reason) => {
  captureException(reason instanceof Error ? reason : new Error('unhandledRejection'));
});
process.on('uncaughtException', (error) => {
  captureException(error);
  console.error('❌ Exceção não tratada:', error.name);
  process.exit(1);
});

const PORT = Number(process.env.PORT) || 3001;

const startServer = async (): Promise<void> => {
  try {
    await prisma.$connect();
    console.log('📦 Conectado ao banco de dados com sucesso');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor rodando na porta ${PORT}`);
      const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
      console.log(`🌐 URL: ${appUrl}`);
    });
  } catch (error) {
    console.error('❌ Erro crítico ao iniciar o servidor:', error);
    process.exit(1);
  }
};

startServer();

