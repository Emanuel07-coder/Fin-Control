import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from 'express-rate-limit';
import routes from "../routes";
import { errorHandler } from "../middleware/error";
import { swaggerDocs } from "./swagger";
import { csrfProtection } from "../middleware/csrf";

const app = express();

// ===========================================================================
// CONFIGURAÇÃO PARA RENDER
// ===========================================================================
app.set('trust proxy', 1);

// ===========================================================================
// 🛡️ HELMET - SEGURANÇA DE BORDA (CSP, HSTS, X-Frame, etc)
// ===========================================================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],  // Tailwind precisa
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: [
        "'self'",
        "https://*.supabase.co",
        "https://fin-control-kohl.vercel.app"
      ],
      fontSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,  // Necessário para Supabase Storage
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// ===========================================================================
// CORS - ACEITA ORIGINS DA VERCEL (production + preview)
// ===========================================================================
const allowedOrigins = [
  'https://fin-control-kohl.vercel.app',
  'http://localhost:5173',
  ...(process.env.FRONTEND_URLS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    console.warn(`❌ CORS bloqueado para origin: ${origin}`);
    return callback(new Error(`Origem ${origin} não permitida pelo CORS`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
  maxAge: 86400,
}));

// ===========================================================================
// RATE LIMIT GLOBAL
// ===========================================================================
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test', // 👈 Adicione esta linha
  handler: (req, res) => {
    res.status(429).json({
      error: 'Muitas requisições. Tente novamente em alguns instantes.',
    });
  },
});

const exportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test', // 👈 Adicione esta linha também
  handler: (req, res) => {
    res.status(429).json({
      error: 'Muitas exportações. Aguarde 1 minuto antes de solicitar outro relatório.',
    });
  },
});

app.use(apiLimiter);
app.use(['/api/user/export', '/api/user/me/export'], exportLimiter);

// ===========================================================================
// BODY PARSER COM LIMITE REDUZIDO (proteção contra DoS por payload)
// ===========================================================================
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

app.use(csrfProtection);

// Health check (antes das rotas autenticadas)
app.get('/api/health', (req, res) => {
  res.status(200).json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Rotas
app.use("/api", routes);

// 404 JSON para rotas desconhecidas
app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

// Error handler
app.use(errorHandler);

// Swagger docs
if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT) || 3001;
  swaggerDocs(app, port);
}

export default app;
