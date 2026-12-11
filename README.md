# Fin-Control

[![CI/CD](https://github.com/Emanuel07-coder/Fin-Control/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/Emanuel07-coder/Fin-Control/actions/workflows/ci-cd.yml)

**Site no ar:** https://fin-control.me

Controle financeiro pessoal full-stack com autenticação segura (JWT + refresh tokens), isolamento de dados por usuário, gerenciamento de orçamentos, categorias, transações, contas, dashboards e conformidade LGPD/CDC.

## Sumário

- [Visão Geral](#visão-geral)
- [Arquitetura](#arquitetura)
- [API Endpoints](#api-endpoints)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Segurança e Conformidade](#segurança-e-conformidade)
- [Setup e Instalação](#setup-e-instalação)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Testes](#testes)
- [Documentação da API (Swagger)](#documentação-da-api-swagger)
- [Licença](#licença)
- [Deploy](#deploy)
- [Contribuindo](#contribuindo)

## Visão Geral

Fin-Control é uma aplicação full-stack para controle financeiro pessoal, permitindo aos usuários:

- Gerenciar receitas e despesas por categoria, com categorias separadas por tipo (receita, despesa ou ambas)
- Criar e acompanhar orçamentos mensais com alertas de limite
- Gerenciar contas com saldo inicial e transferências entre contas (sem virar receita/despesa nos totais)
- Importar extrato bancário OFX/CSV com prévia editável, categorização automática e deduplicação
- Visualizar dashboard com saldo, totais, transações recentes e gráficos por categoria
- Recuperar a senha e verificar o e-mail por link enviado via Resend
- Exportar todos os dados em JSON (direito à portabilidade — LGPD)
- Excluir conta e todos os dados associados (LGPD)
- Autenticação segura com JWT, refresh tokens e cookies HttpOnly
- Navegação acessível (WCAG/LBI): HTML semântico, ARIA, foco visível por teclado

## Arquitetura

O projeto é um **monorepo** dividido em duas pastas:

```
Fin-Control/
├── backend/          # Node.js + Express + TypeScript + Prisma + PostgreSQL
│   └── prisma/       # Schema e migrações do banco de dados
└── frontend/         # React + Vite + TypeScript + Tailwind CSS
```

```mermaid
graph TB
    subgraph Frontend [Frontend (React/Vite)]
        direction TB
        UI[Interface do Usuário] --> State[Zustand + TanStack Query]
        State --> HttpClient[Axios (com withCredentials)]
    end

    subgraph Backend [Backend (Node.js/Express)]
        direction TB
        ApiRoutes[Rotas da API] --> Middleware[Auth + Rate Limit + Error]
        Middleware --> Controllers[Controllers]
        Controllers --> Services[Services (Lógica de Negócio)]
        Services --> Prisma[Prisma ORM]
        Prisma --> DB[(Banco de Dados PostgreSQL)]
    end

    Frontend -->|HTTP requests (cookies HttpOnly)| Backend
    Backend -->|HTTP responses| Frontend
```

### Camadas da Aplicação

1. **Frontend**: React 18 + Vite, Tailwind CSS para estilização, Lucide React para ícones, Framer Motion para animações, Zustand para estado global, TanStack Query para cache de servidor, React Hook Form + Zod para formulários, Playwright para testes E2E.
2. **Backend**: API RESTful com Node.js, Express e TypeScript. Prisma ORM; o isolamento entre usuários é garantido na aplicação com filtros por `userId` em todas as consultas e validações de propriedade de categorias.
3. **Banco de Dados**: PostgreSQL com schema Prisma contendo tabelas: `users`, `categories`, `transactions`, `budgets`, `accounts`, `refresh_tokens`, `auth_tokens` (tokens de verificação de e-mail e recuperação de senha, guardados apenas como hash). Políticas de Row Level Security existem no banco como camada adicional para papéis não-donos das tabelas; a conexão da aplicação (dona das tabelas) não é restringida por elas, por isso a proteção principal é o filtro por `userId` na aplicação.

## 🔌 API Endpoints

Todas as rotas estão sob o prefixo `/api`. Rotas de usuário exigem autenticação via JWT (Bearer token) e cookies HttpOnly.

### Autenticação (`/api/auth`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| POST | `/api/auth/register` | Registrar novo usuário (com checkbox de termos LGPD) | Não |
| POST | `/api/auth/login` | Autenticar usuário | Não |
| POST | `/api/auth/refresh` | Renovar access token via refresh token | Não |
| POST | `/api/auth/logout` | Logout da sessão atual | Sim |
| POST | `/api/auth/logout-all` | Logout de todas as sessões (revoga refresh tokens) | Sim |
| DELETE | `/api/auth/me` | Excluir conta e todos os dados associados (LGPD) | Sim |
| GET | `/api/auth/profile` | Obter perfil do usuário logado | Sim |
| PUT | `/api/auth/profile` | Atualizar perfil do usuário | Sim |
| POST | `/api/auth/change-password` | Alterar senha do usuário | Sim |
| POST | `/api/auth/forgot-password` | Solicitar link de recuperação de senha por e-mail (resposta genérica) | Não |
| POST | `/api/auth/reset-password` | Redefinir a senha com o token recebido por e-mail | Não |
| POST | `/api/auth/verify-email` | Verificar o e-mail com o token recebido | Não |
| POST | `/api/auth/resend-verification` | Reenviar o e-mail de verificação | Sim |

### Usuário (`/api/user`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/user/me` | Obter dados do usuário autenticado | Sim |
| GET | `/api/user/export` | Exportar transações do usuário | Sim |
| GET | `/api/user/me/export` | Exportação completa de todos os dados (JSON) — LGPD Portabilidade | Sim |

### Categorias (`/api/categories`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/categories` | Listar categorias do usuário | Sim |
| POST | `/api/categories` | Criar nova categoria | Sim |
| GET | `/api/categories/:id` | Obter categoria por ID | Sim |
| PUT | `/api/categories/:id` | Atualizar categoria (verificação de propriedade) | Sim |
| DELETE | `/api/categories/:id` | Excluir categoria (verificação de propriedade) | Sim |

### Transações (`/api/transactions`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/transactions` | Listar transações com filtros opcionais | Sim |
| POST | `/api/transactions` | Criar nova transação | Sim |
| POST | `/api/transactions/batch` | Criar transações em lote (importação de extrato, com deduplicação) | Sim |
| GET | `/api/transactions/:id` | Obter transação por ID | Sim |
| PUT | `/api/transactions/:id` | Atualizar transação (verificação de propriedade) | Sim |
| DELETE | `/api/transactions/:id` | Excluir transação (verificação de propriedade) | Sim |

### Orçamentos (`/api/budgets`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/budgets` | Listar orçamentos do usuário | Sim |
| POST | `/api/budgets` | Criar novo orçamento | Sim |
| GET | `/api/budgets/:id` | Obter orçamento por ID | Sim |
| PUT | `/api/budgets/:id` | Atualizar orçamento (verificação de propriedade) | Sim |
| DELETE | `/api/budgets/:id` | Excluir orçamento (verificação de propriedade) | Sim |

### Dashboard (`/api/dashboard`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/dashboard` | Resumo do dashboard: saldo, receitas, despesas, transações recentes, alertas de orçamento | Sim |
| GET | `/api/dashboard/charts` | Dados dos gráficos do dashboard (agregação por categoria) | Sim |

### Contas (`/api/accounts`)

| Método | Rota | Descrição | Protegido |
|--------|------|-----------|-----------|
| GET | `/api/accounts` | Listar contas com saldo atual | Sim |
| POST | `/api/accounts` | Criar conta (com saldo inicial) | Sim |
| POST | `/api/accounts/transfer` | Transferir entre contas | Sim |
| PUT | `/api/accounts/:id` | Atualizar conta | Sim |
| DELETE | `/api/accounts/:id` | Excluir conta (transações são mantidas) | Sim |

## Tecnologias Utilizadas

### Frontend (`frontend/`)

| Tecnologia | Versão | Uso |
|------------|--------|-----|
| React | 18.3.1 | Interface do usuário |
| Vite | 8.3.1 | Build tool e dev server |
| TypeScript | 5.5.3 | Tipagem estática |
| Tailwind CSS | 3.4.10 | Estilização utility-first |
| Lucide React | 0.441.0 | Ícones |
| Framer Motion | 12.38.0 | Animações |
| Zustand | 4.5.2 | Gerenciamento de estado |
| TanStack Query | 5.100.6 | Cache e sincronização de servidor |
| React Hook Form | 7.52.2 | Formulários |
| Zod | 4.6.7 | Validação de esquemas |
| Axios | 1.7.7 | Cliente HTTP (com `withCredentials: true`) |
| date-fns | 3.6.0 | Manipulação de datas |
| Playwright | 1.49.0 | Testes E2E |
| Vitest | 5.0.2 | Testes unitários |

### Backend (`backend/`)

| Tecnologia | Versão | Uso |
|------------|--------|-----|
| Node.js | 22 | Runtime |
| Express | 4.19.2 | Framework web |
| TypeScript | 5.5.3 | Tipagem estática |
| Prisma ORM | 6.3.1 | ORM e migrações |
| PostgreSQL | 14+ | Banco de dados relacional |
| JSON Web Tokens | 9.0.3 | Autenticação |
| bcryptjs | 2.4.3 | Hash de senhas |
| Zod | 4.6.7 | Validação de dados |
| Swagger/OpenAPI | 6.2.8 / 5.0.1 | Documentação da API |
| Helmet | 7.2.0 | Segurança de cabeçalhos HTTP |
| CORS | 2.8.5 | Compartilhamento de recursos entre origens |
| express-rate-limit | 8.4.1 | Limitação de taxa |
| pdfkit | 0.15.0 | Geração de PDF |
| Resend | API HTTP | Envio de e-mails transacionais (verificação e recuperação de senha) |

### DevOps & Testing

| Tecnologia | Uso |
|------------|-----|
| Vitest | Testes unitários e de integração (backend e frontend) |
| Playwright | Testes E2E (frontend) |
| GitHub Actions | CI/CD (`.github/workflows/ci-cd.yml`) |
| ESLint | Linting de código |
| Prettier | Formatação de código |

## Segurança e Conformidade

### Segurança (P0 a P2)

- **JWT com validação obrigatória**: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` e `JWT_ACCESS_SECRET` são validadas na inicialização do servidor (`backend/src/config/env.ts`).
- **Refresh token rotation**: tokens armazenados como cookies HttpOnly, reenviados automaticamente pelo Axios (`withCredentials: true`).
- **Sessões múltiplas**: login em um dispositivo não derruba os outros; refresh tokens são guardados apenas como hash SHA-256 e só viajam em cookie HttpOnly (nunca no JSON). A sessão é restaurada ao recarregar a página.
- **CSRF protection**: token CSRF (cookie + header `X-CSRF-Token`) validado no backend com comparação em tempo constante para métodos de escrita com cookies de sessão.
- **Rate limiting**: limitação de 10 requisições por minuto em rotas de autenticação.
- **Row Level Security (RLS)**: políticas presentes nas tabelas sensíveis como defesa adicional para conexões que não sejam donas das tabelas (a aplicação usa filtros por `userId`).
- **Defesa em profundidade**: filtros por `userId`, validação de propriedade de categorias e verificação explícita de propriedade em update/delete.
- **Helmet + CORS**: cabeçalhos de segurança e controle de origem.

### Conformidade LGPD e CDC (P4)

- **Direito à Portabilidade**: endpoint `GET /api/user/me/export` retorna todos os dados do usuário em JSON para download.
- **Direito à Exclusão**: endpoint `DELETE /api/auth/me` remove a conta e todos os dados associados (transações, categorias, orçamentos, refresh tokens) em cascata.
- **Consentimento Explícito**: checkbox obrigatório no registro ("Li e concordo com os Termos de Uso e Política de Privacidade").
- **Cookie Banner**: aviso no rodapé sobre cookies essenciais, com preferência salva em `localStorage`.
- **Transparência**: páginas `/terms` (Termos de Uso) e `/privacy` (Política de Privacidade) com conteúdo estruturado.
- **Canal de Atendimento (CDC)**: link "Fale Conosco" acessível.

### Acessibilidade (P5 — WCAG/LBI)

- **HTML semântico**: `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`.
- **ARIA labels**: `aria-label` em botões com ícones, `aria-expanded` no menu mobile, `aria-current="page"` no link ativo.
- **Ícones decorativos**: `aria-hidden="true"` para leitores de tela.
- **Foco visível**: `focus-visible:ring-2` com cor primária (dourado) em botões e inputs.
- **Hierarquia de cabeçalhos**: um único `<h1>` por página, `<h2>` e `<h3>` em ordem lógica.
- **Navegação por teclado**: todos os interativos acessíveis via `Tab`.

## Setup e Instalação

### Pré-requisitos

- Node.js >= 20 (recomendado 22)
- PostgreSQL >= 14
- Git

### Passo a Passo

1. **Clonar o repositório**

   ```bash
   git clone https://github.com/Emanuel07-coder/Fin-Control.git
   cd Fin-Control
   ```

2. **Setup em um comando (recomendado)**

   Com Docker e Node 22 (`.nvmrc`) instalados, na raiz do repositório:

   ```bash
   cp backend/.env.example backend/.env   # ajuste os segredos JWT
   npm run setup   # sobe o Postgres (docker-compose), instala os dois lados, migra e roda o seed
   npm run dev:backend    # terminal 1
   npm run dev:frontend   # terminal 2
   ```

   Os passos manuais abaixo são o equivalente, para quem não usa Docker.

3. **Configurar variáveis de ambiente**

   Copie o arquivo `.env.example` para `.env` no backend e preencha:

   ```bash
   cd backend
   cp .env.example .env
   ```

   Exemplo de `.env`:

   ```env
   # Banco de dados
   DATABASE_URL="postgresql://usuario:senha@localhost:5432/fincontrol?schema=public"
   DIRECT_URL="postgresql://fincontrol:fincontrol_dev@localhost:5432/fincontrol_dev"

   # JWT (gere com: openssl rand -base64 64)
   JWT_SECRET="sua-chave-secreta-aqui"
   JWT_REFRESH_SECRET="sua-chave-refresh-aqui"
   JWT_ACCESS_SECRET="sua-chave-access-aqui"

   # Servidor
   PORT=3001
   NODE_ENV="development"
   # URL do frontend, usada nos links dos e-mails
   APP_URL="http://localhost:5173"

   # E-mail transacional (opcional em dev; sem a chave, e-mails não são enviados)
   RESEND_API_KEY=""
   EMAIL_FROM="FinControl <nao-responda@fin-control.me>"
   ```

   No frontend, crie `.env` baseado em:

   ```env
   VITE_API_URL="http://localhost:3001/api"
   ```

4. **Instalar dependências**

   ```bash
   # Backend
   cd backend
   npm install

   # Frontend
   cd ../frontend
   npm install
   ```

5. **Executar migrações e seed do banco de dados**

   ```bash
   cd backend
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed   # categorias padrão (sem isso o app sobe sem categorias)
   ```

6. **Iniciar a aplicação**

   ```bash
   # Backend (terminal 1)
   cd backend
   npm run dev

   # Frontend (terminal 2)
   cd frontend
   npm run dev
   ```

7. **Acessar a aplicação**

   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3001
   - Documentação Swagger: http://localhost:3001/api/docs

## Segurança (resumo)

- Escrita de dados exige e-mail verificado; leitura continua liberada.
- MFA TOTP opcional em Configurações; com MFA ativo, o login pede o código do autenticador.
- Excluir conta e exportar dados exigem a senha atual (reautenticação).
- Trava progressiva de login por conta, além do rate limit por IP.
- Isolamento entre usuários é feito na aplicação (filtro por `userId` em toda consulta); o RLS do banco é defesa complementar — detalhes em `backend/docs/seguranca-rls.md`. Backup/restore e rollback: `backend/docs/runbook-backup.md`.

## Testes

### Backend

O backend possui 114 testes passando cobrindo services, controllers, autenticação e os fluxos de verificação de e-mail/recuperação de senha. Os testes de integração exigem um banco de teste (nome contendo `test`).

```bash
cd backend
npm test
```

### Frontend

São 14 testes unitários (Vitest), incluindo o parser de importação de extrato OFX/CSV.

```bash
cd frontend
npm test
```

### Testes E2E (Playwright)

Configurados para rodar contra o servidor de desenvolvimento:

```bash
cd frontend
npx playwright test
```

### Validação de tipos e schema

```bash
# Backend
cd backend
npx tsc --noEmit
npx prisma validate

# Frontend
cd frontend
node ./node_modules/typescript/bin/tsc --noEmit
```

## Documentação da API (Swagger)

A documentação interativa está disponível via Swagger UI:

- UI: http://localhost:3001/api/docs
- JSON: http://localhost:3001/api/docs.json

## Plano de Teste Manual

Um checklist detalhado para validação manual no navegador está disponível em `MANUAL_TEST_PLAN.md`, cobrindo registro, login, navegação por teclado (Tab), exportação de dados, exclusão de conta, cookie banner e páginas de transparência.

## Variáveis de Ambiente

### Backend (`backend/.env`)

| Variável | Descrição | Obrigatório |
|----------|-----------|-------------|
| `DATABASE_URL` | String de conexão PostgreSQL (aplicação) | Sim |
| `DIRECT_URL` | Conexão direta PostgreSQL para migrations | Sim |
| `FRONTEND_URLS` | Origens extras liberadas no CORS (vírgula) | Não |
| `JWT_SECRET` | Legado: access tokens, só se `JWT_ACCESS_SECRET` não estiver definida | Não |
| `JWT_REFRESH_SECRET` | Chave para assinar refresh tokens | Sim |
| `JWT_ACCESS_SECRET` | Chave principal dos access tokens (precedência sobre `JWT_SECRET`) | Sim* |
| `PORT` | Porta do servidor | Não (padrão: 3001) |
| `NODE_ENV` | Ambiente (`development`/`production`) | Não |
| `APP_URL` | URL pública do frontend, usada nos links dos e-mails (ex.: `https://fin-control.me`) | Não |
| `RESEND_API_KEY` | Chave da API do Resend para envio de e-mails; sem ela, e-mails não são enviados | Não |
| `EMAIL_FROM` | Remetente dos e-mails (padrão: `FinControl <nao-responda@fin-control.me>`) | Não |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Anti-abuso compartilhado (trava de login e limite do esqueci-senha) no Upstash Redis via REST; sem elas, o estado fica na memória do processo e zera em restart | Não |
| `SENTRY_DSN` | Captura de erros inesperados do backend no Sentry (sem PII/dado financeiro); sem ela, nada é enviado | Não |

### Frontend (`frontend/.env`)

| Variável | Descrição |
|----------|-----------|
| `VITE_API_URL` | URL base da API backend (ex.: `https://seu-backend.onrender.com/api`) |
| `VITE_SENTRY_DSN` | Captura de erros do navegador no Sentry (opcional; sem ela, nada é enviado) |

## Licença

Este projeto está licenciado sob a licença MIT — veja o arquivo [LICENSE](LICENSE) para detalhes.

## Deploy

### Backend — Render

O backend é hospedado no **Render** como Web Service, com o banco PostgreSQL no **Supabase**.

**Configuração no Render:**
1. Conecte o repositório GitHub (`Emanuel07-coder/Fin-Control`)
2. Crie um **Web Service** com:
   - **Root Directory**: `backend`
   - **Build Command**: `npm ci && npm run build`
     - TypeScript, `@types/*` e o CLI do Prisma ficam em `dependencies` justamente para o build funcionar com a instalação de produção do Render, sem `--include=dev`. A configuração também está versionada em `render.yaml`.
   - **Start Command**: `npm start`
     - O script roda `prisma migrate deploy && node dist/server.js`, ou seja, as migrations são aplicadas no start.
   - **Environment**: Node
   - **Node Version**: 22
3. Adicione as variáveis de ambiente (Settings → Environment):
   - `DATABASE_URL` e `DIRECT_URL` — strings do pooler do Supabase (abaixo)
   - `JWT_REFRESH_SECRET`, `JWT_ACCESS_SECRET` — gere com `openssl rand -base64 64`
   - `NODE_ENV=production`
   - `APP_URL=https://fin-control.me` (URL do frontend, usada nos links dos e-mails)
   - `RESEND_API_KEY` — chave da API do Resend (domínio `fin-control.me` verificado)
   - Opcionais: `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` (anti-abuso compartilhado) e `SENTRY_DSN` (captura de erros)

**Banco de Dados (Supabase PostgreSQL via pooler):**
- `DATABASE_URL`: transaction pooler, porta `6543`, com `?pgbouncer=true`
- `DIRECT_URL`: session pooler, porta `5432` (host terminando em `pooler.supabase.com`), usada pelas migrations
- Não use o host direto `db.<projeto>.supabase.co`: ele só responde em IPv6 e o Render sai por IPv4, então a conexão falha.
- Copie as strings prontas em Supabase → Connect → ORMs/Prisma e substitua a senha.

**Deploy:**
- Automático pelo CI: merge na `main` com checks verdes dispara o deploy do backend (API do Render) e do frontend (Vercel). Os 5 secrets abaixo já estão cadastrados no GitHub.
- Deploy manual no Render (Manual Deploy → Deploy latest commit) continua disponível como contingência.

### Frontend — Vercel

O frontend é hospedado no **Vercel**, no domínio **https://fin-control.me** (`www` redireciona para o apex).

**Configuração no Vercel:**
1. Importe o repositório GitHub
2. **Framework Preset**: Vite
3. **Root Directory**: `frontend`
4. **Build Command**: `npm run build`
5. **Output Directory**: `dist`
6. Variáveis de ambiente:
   - `VITE_API_URL=https://fin-control.onrender.com/api` (URL da API no Render)
   - Opcional: `VITE_SENTRY_DSN` (captura de erros do navegador; exige redeploy para entrar no bundle)

**Deploy:**
- Automático pelo CI a cada merge na `main` (job com Vercel CLI a partir da raiz do repositório, pois o Root Directory do projeto é `frontend`).

### Secrets do GitHub (Configure em Settings → Secrets and variables → Actions)

| Secret | Descrição | Onde obter |
|--------|-----------|------------|
| `RENDER_API_KEY` | API Key do Render | Render Dashboard → Account → API Keys |
| `RENDER_BACKEND_SERVICE_ID` | ID do Web Service backend | Render Dashboard → Service → Settings → ID |
| `VERCEL_TOKEN` | Token de acesso Vercel | Vercel → Account → Tokens |
| `VERCEL_ORG_ID` | ID da organização Vercel | `vercel inspect <project>` ou dashboard |
| `VERCEL_PROJECT_ID` | ID do projeto Vercel | `vercel inspect <project>` ou dashboard |

---

## Contribuindo

1. Faça um fork do projeto
2. Crie uma branch para sua feature (`git checkout -b feature/nome-da-feature`)
3. Commit suas mudanças (`git commit -m 'feat: adiciona alguma coisa'`)
4. Push para a branch (`git push origin feature/nome-da-feature`)
5. Abra um Pull Request

---

Feito para o controle financeiro pessoal, com foco em segurança, conformidade LGPD/CDC e acessibilidade web.
