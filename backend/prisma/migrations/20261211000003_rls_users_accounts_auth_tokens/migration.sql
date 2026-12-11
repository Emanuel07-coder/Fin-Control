-- RLS nas tabelas que faltavam (users, accounts, auth_tokens) e revogação
-- dos grants dos roles públicos do Supabase (anon/authenticated).
--
-- Por que não quebra a aplicação: a app conecta como DONA das tabelas e
-- RLS sem FORCE não se aplica ao dono. Sem policies, roles não-donos
-- sujeitos a RLS (anon/authenticated via PostgREST) têm acesso negado
-- por padrão (default-deny). NÃO criar policies permissivas aqui.
-- Ver docs/seguranca-rls.md.
--
-- Idempotente: ENABLE ROW LEVEL SECURITY pode repetir; os REVOKEs só
-- rodam se os roles existirem (em Postgres local eles não existem).

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_tokens" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  role_name TEXT;
  table_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      FOREACH table_name IN ARRAY ARRAY[
        'users', 'accounts', 'auth_tokens',
        'categories', 'transactions', 'budgets', 'refresh_tokens'
      ] LOOP
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, role_name);
      END LOOP;
    END IF;
  END LOOP;
END $$;
