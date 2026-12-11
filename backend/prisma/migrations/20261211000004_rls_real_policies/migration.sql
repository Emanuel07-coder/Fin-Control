-- RLS real: policies estritas por usuário em todas as tabelas da app.
--
-- Como funciona (ver docs/seguranca-rls.md):
-- - A aplicação, com RLS_ENFORCED=true, aplica por transação
--   app.current_user_id (requisição autenticada) ou app.auth_mode='auth'
--   (fluxos públicos de login/cadastro/refresh/recuperação).
-- - Tabelas de dados (categories, transactions, budgets, accounts) só
--   enxergam linhas do próprio usuário; categorias padrão (userId NULL,
--   isDefault) são legíveis por qualquer usuário autenticado, mas não
--   podem ser criadas/alteradas pela app (WITH CHECK exige userId próprio).
-- - Tabelas de autenticação (users, refresh_tokens, auth_tokens) também
--   liberam o modo 'auth', necessário para login/cadastro sem sessão.
-- - Sem nenhum dos settings, tudo é negado (default-deny).
--
-- Por que não quebra a produção atual: a app ainda conecta como DONA das
-- tabelas e RLS sem FORCE não se aplica ao dono. A imposição começa
-- quando a conexão passa para o role restrito fincontrol_app (passo
-- manual no Supabase + troca da DATABASE_URL no Render, com rollback =
-- voltar a conexão antiga). NÃO ligar FORCE: migrations e seed rodam
-- como dono via DIRECT_URL e precisam de acesso total.

-- Remove as policies antigas permissivas (decorativas).
DROP POLICY IF EXISTS "categories_user_scoped" ON "categories";
DROP POLICY IF EXISTS "transactions_user_scoped" ON "transactions";
DROP POLICY IF EXISTS "budgets_user_scoped" ON "budgets";
DROP POLICY IF EXISTS "refresh_tokens_user_scoped" ON "refresh_tokens";

-- Garante RLS ligado em todas (idempotente).
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "budgets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "refresh_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_tokens" ENABLE ROW LEVEL SECURITY;

-- users: a própria linha, ou modo auth (login/cadastro/recuperação).
DROP POLICY IF EXISTS "users_rls" ON "users";
CREATE POLICY "users_rls" ON "users"
  FOR ALL
  USING (
    "id" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  )
  WITH CHECK (
    "id" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  );

-- categories: próprias + padrão legíveis; escrita só nas próprias.
DROP POLICY IF EXISTS "categories_rls" ON "categories";
CREATE POLICY "categories_rls" ON "categories"
  FOR ALL
  USING (
    "userId" = current_setting('app.current_user_id', true)
    OR ("userId" IS NULL AND "isDefault" = true)
  )
  WITH CHECK (
    "userId" = current_setting('app.current_user_id', true)
  );

-- transactions / budgets / accounts: só as próprias.
DROP POLICY IF EXISTS "transactions_rls" ON "transactions";
CREATE POLICY "transactions_rls" ON "transactions"
  FOR ALL
  USING ("userId" = current_setting('app.current_user_id', true))
  WITH CHECK ("userId" = current_setting('app.current_user_id', true));

DROP POLICY IF EXISTS "budgets_rls" ON "budgets";
CREATE POLICY "budgets_rls" ON "budgets"
  FOR ALL
  USING ("userId" = current_setting('app.current_user_id', true))
  WITH CHECK ("userId" = current_setting('app.current_user_id', true));

DROP POLICY IF EXISTS "accounts_rls" ON "accounts";
CREATE POLICY "accounts_rls" ON "accounts"
  FOR ALL
  USING ("userId" = current_setting('app.current_user_id', true))
  WITH CHECK ("userId" = current_setting('app.current_user_id', true));

-- refresh_tokens / auth_tokens: próprias, ou modo auth (refresh,
-- recuperação e verificação acontecem sem sessão autenticada).
DROP POLICY IF EXISTS "refresh_tokens_rls" ON "refresh_tokens";
CREATE POLICY "refresh_tokens_rls" ON "refresh_tokens"
  FOR ALL
  USING (
    "userId" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  )
  WITH CHECK (
    "userId" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  );

DROP POLICY IF EXISTS "auth_tokens_rls" ON "auth_tokens";
CREATE POLICY "auth_tokens_rls" ON "auth_tokens"
  FOR ALL
  USING (
    "userId" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  )
  WITH CHECK (
    "userId" = current_setting('app.current_user_id', true)
    OR current_setting('app.auth_mode', true) = 'auth'
  );

-- Grants do role restrito da aplicação, se ele já existir (criado
-- manualmente no Supabase; em Postgres local/CI ele não existe).
-- Só DML nas tabelas da app: sem DDL, sem acesso a _prisma_migrations.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fincontrol_app') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA public TO fincontrol_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE '
      || 'public.users, public.categories, public.transactions, '
      || 'public.accounts, public.budgets, public.refresh_tokens, '
      || 'public.auth_tokens TO fincontrol_app';
  END IF;
END $$;
