# Runbook — backup, restore, rollback e rotação de segredos

Fin-Control: backend no Render, banco PostgreSQL no Supabase, frontend na Vercel.
Este documento é operacional: nenhum comando aqui deve rodar contra produção
sem confirmação explícita e janela combinada.

## 1. Backup do banco (Supabase)

### Automático (plano do Supabase)
- Verificar em **Supabase Dashboard → Database → Backups** se os backups
  diários estão ativos e qual a retenção do plano atual.
- Se o plano tiver **Point-in-Time Recovery (PITR)**, anotar a janela
  (ex.: 7 dias) — é a forma mais rápida de voltar a um instante exato.

### Manual (antes de migration arriscada, ou exportação periódica)
Usar a **Direct connection** (porta 5432, não o pooler) para `pg_dump`:

```bash
# DIRECT_URL vem das env vars do Render / painel do Supabase (nunca commitar)
pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges \
  --file="fincontrol-$(date +%Y%m%d-%H%M).dump"
```

- Guardar o arquivo fora do repositório (cofre de arquivos / storage privado),
  com data no nome. O dump contém dados pessoais (LGPD): tratar como sensível,
  criptografar se sair da máquina e apagar cópias antigas.
- Conferir que o dump abre: `pg_restore --list arquivo.dump | head`.

### Restore
1. Criar um banco/projeto Supabase **novo e descartável** para validar.
2. Restaurar nele primeiro:
   ```bash
   pg_restore --dbname="$URL_DO_BANCO_DESCARTAVEL" --no-owner --no-privileges arquivo.dump
   ```
3. Subir o backend apontando para esse banco (env local) e conferir login,
   transações e `_prisma_migrations`.
4. Só então decidir: restaurar em produção (janela de manutenção, backend
   parado) ou apontar `DATABASE_URL`/`DIRECT_URL` do Render para o banco
   restaurado. Nunca restaurar por cima de produção sem o passo 1–3.

> Restore de backup automático/PITR pelo painel do Supabase sobrescreve o
> banco do projeto: tratar com o mesmo cuidado (validar em projeto separado
> quando o plano permitir restore para novo projeto).

## 2. Rollback de deploy / migration

O start do backend roda `prisma migrate deploy && node dist/server.js`,
então **deploy novo = código novo + migrations novas aplicadas**.

- **Só código quebrou, migration é aditiva** (coluna nova nullable, índice):
  voltar o deploy no Render para o commit anterior. O código antigo ignora
  colunas/índices novos. É o caso das migrations de 2026-12-11
  (MFA, fingerprint, RLS, normalização de e-mail).
- **Migration destrutiva ou incompatível**: não existe "down" automático no
  Prisma. Opções, nesta ordem:
  1. Migration corretiva nova (preferido): ex.: recriar coluna, corrigir dado.
  2. Restore do backup pré-deploy (seção 1) + deploy do commit anterior —
     perde escritas feitas depois do backup; comunicar usuários se houver.
- Antes de qualquer migration em produção: backup manual (seção 1) e conferir
  `prisma migrate status` contra o banco.
- Baseline já resolvido em 2026-12-10 (P3005): não repetir
  `migrate resolve --applied` das migrations antigas; o histórico em
  `_prisma_migrations` já está consistente.
- Rollback do frontend: redeploy do deployment anterior na Vercel
  (Deployments → ⋯ → Promote/Rollback). Atenção a contratos de API:
  se o backend novo mudou contrato (ex.: export virou POST com senha,
  login pode pedir `totpCode`), frontend antigo + backend novo pode quebrar
  fluxos específicos — rollback deve ser coordenado dos dois lados.

## 3. Rotação de segredos

Segredos vivem só nas env vars do Render (backend), da Vercel (frontend,
se houver) e nos secrets do GitHub (CI/deploy). Nunca no repositório/chat.

| Segredo | Onde | Efeito de rotacionar |
|---|---|---|
| `JWT_ACCESS_SECRET` | Render | Access tokens atuais (15 min) invalidam; usuários renovam via refresh. Impacto mínimo. |
| `JWT_REFRESH_SECRET` | Render | **Todos** os refresh tokens invalidam (logout geral) **e os segredos TOTP do MFA ficam ilegíveis** (a chave de cifra é derivada dele via HKDF): quem tem MFA precisa desativar/reativar — na prática, sem o segredo antigo não dá para desativar pelo fluxo normal; seria preciso limpar `totpSecretEncrypted`/`totpEnabledAt` no banco para essas contas. Rotacionar só com plano de comunicação. |
| `DATABASE_URL` / `DIRECT_URL` (senha do Supabase) | Render + Supabase | Trocar a senha no Supabase, atualizar as duas env vars e redeploy. Janela curta de indisponibilidade. |
| `RESEND_API_KEY` | Render + Resend | Criar chave nova no Resend, trocar a env, redeploy, revogar a antiga. |
| Tokens de deploy (Vercel/Render) | GitHub secrets | Gerar token novo no provedor, atualizar o secret, revogar o antigo. |

Procedimento padrão:
1. Gerar o valor novo no provedor (nunca reutilizar valor antigo).
2. Atualizar a env var/secret no destino.
3. Redeploy/restart do serviço que consome.
4. Validar: `/api/health` 200, login de teste, fluxo afetado.
5. Revogar o valor antigo no provedor.
6. Registrar data e motivo da rotação (sem o valor) no histórico do projeto.

Em caso de vazamento suspeito: rotacionar primeiro o segredo vazado,
depois investigar; se for `JWT_REFRESH_SECRET`, assumir logout geral +
reativação de MFA (acima) e avisar os usuários.

## 4. Checklist rápido de incidente

1. `/api/health` — 503 indica banco inacessível/timeout (sem detalhe exposto).
2. Logs do Render: linhas JSON `http_request`/`http_error` com `requestId`
   (o mesmo id volta no header `X-Request-Id` e no corpo de erro).
3. Status do Supabase e do Render (páginas públicas de status).
4. Último deploy/migration: comparar com o início dos sintomas.
5. Se for migration: seção 2. Se for dado corrompido: seção 1 (PITR/backup).
