# Segurança — Row Level Security (RLS) real

## Modelo

Duas camadas de isolamento entre usuários:

1. **Aplicação**: `where: { userId }` em todas as consultas.
2. **Banco (RLS)**: policies por usuário em todas as tabelas. Mesmo que
   uma consulta esqueça o filtro, o banco só devolve/altera linhas do
   usuário da sessão.

A camada 2 só impõe algo quando a aplicação conecta com um role
**não-dono** das tabelas (`fincontrol_app`, só DML) e com
`RLS_ENFORCED=true`. Conectando como dono (dev, testes, migrations,
seed via `DIRECT_URL`), RLS sem FORCE não se aplica — de propósito:
migrations e seed precisam de acesso total. **Não ligar FORCE.**

## Como o contexto chega ao banco

- `authenticateToken` define o contexto `user` (id do JWT) para toda a
  requisição; rotas públicas de auth (login, cadastro, refresh,
  recuperação/verificação) usam o contexto `auth`.
- Com `RLS_ENFORCED=true`, cada operação Prisma roda numa transação
  curta que aplica `app.current_user_id` / `app.auth_mode` com
  `set_config(..., true)` (escopo de transação, seguro com PgBouncer
  em modo transaction). Transações interativas usam
  `withRlsTransaction` — nunca `prisma.$transaction` direto.
- Sem contexto e sem `auth`, as policies negam tudo (default-deny).

## Policies (migration 20261211000004)

- `categories`, `transactions`, `budgets`, `accounts`: só linhas do
  próprio usuário; categorias padrão (`userId` NULL, `isDefault`) são
  legíveis por usuário autenticado, mas o `WITH CHECK` impede criar ou
  alterar categoria padrão pela app.
- `users`, `refresh_tokens`, `auth_tokens`: a própria linha, ou modo
  `auth` (login/cadastro/refresh/recuperação acontecem sem sessão).
  O modo `auth` **não** libera tabelas de dados.
- `anon`/`authenticated` (PostgREST) seguem sem grants: default-deny.

## Ativação em produção (manual, com rollback)

1. No SQL Editor do Supabase, criar o role restrito com senha forte
   (a senha não passa por chat nem pelo repositório):

   ```sql
   CREATE ROLE fincontrol_app LOGIN PASSWORD '<senha-forte>';
   GRANT USAGE ON SCHEMA public TO fincontrol_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
     public.users, public.categories, public.transactions,
     public.accounts, public.budgets, public.refresh_tokens,
     public.auth_tokens TO fincontrol_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fincontrol_app;
   ```

2. No Render, trocar só o usuário/senha da `DATABASE_URL` para
   `fincontrol_app.<ref-do-projeto>` (pooler, porta 6543,
   `?pgbouncer=true`) e adicionar `RLS_ENFORCED=true`.
   A `DIRECT_URL` **não** muda: migrations continuam como dono.
3. Deploy e testar login, dashboard, transações, gráficos e logout.

**Rollback**: voltar a `DATABASE_URL` antiga e remover
`RLS_ENFORCED`. As policies ficam dormentes para o dono.

## Regras para não quebrar

1. Tabela nova: habilitar RLS e criar policy na mesma migration, e
   conceder DML ao `fincontrol_app` (o default privilege acima cobre
   tabelas futuras criadas pelo dono, mas confira).
2. Rota pública nova que precise do banco: avaliar se cabe no modo
   `auth` (só tabelas de autenticação) — nunca liberar tabela de dados
   sem usuário.
3. Não criar policies permissivas (`USING (true)`) nem grants para
   `anon`/`authenticated`.
4. Conferência periódica no Supabase: **Database → Tables** mostra o
   status de RLS por tabela; o advisor de segurança aponta tabela
   pública sem RLS.
