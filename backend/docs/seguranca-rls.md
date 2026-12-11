# Segurança — Row Level Security (RLS) e exposição via PostgREST

## Modelo atual

- A aplicação (Prisma no Render) conecta como **dona das tabelas**.
  RLS **sem FORCE** não se aplica ao dono, então a app não é afetada.
- O isolamento entre usuários é feito na camada de aplicação
  (`where: { userId }` em todas as consultas), não pelo RLS.
- O RLS aqui é **defesa em profundidade** contra a API pública do Supabase
  (PostgREST), que expõe tabelas do schema `public` para os roles
  `anon`/`authenticated` quando eles têm grants.

## O que as migrations fazem

- `20261105*` (antigas): RLS habilitado em `categories`, `transactions`,
  `budgets`, `refresh_tokens`, com policies permissivas baseadas em
  `app.current_user_id` (sem o setting, tudo visível) e sem FORCE.
  Na prática essas policies **não isolam nada** para quem acessa via
  PostgREST — são decorativas. O que protege é a revogação de grants abaixo.
- `20261211000003_rls_users_accounts_auth_tokens`:
  - Habilita RLS em `users`, `accounts` e `auth_tokens` (faltavam),
    **sem policies** → default-deny para roles não-donos.
  - Revoga `ALL` de `anon` e `authenticated` em todas as tabelas da app
    (se os roles existirem; idempotente e seguro em Postgres local).

## Regras para não quebrar / não reabrir

1. **Não** criar policies permissivas (`USING (true)`) nem conceder grants
   a `anon`/`authenticated` nas tabelas da app. O frontend não usa
   PostgREST/Supabase-js para dados — só a API do backend.
2. **Não** ligar `FORCE ROW LEVEL SECURITY` sem antes implementar o
   contexto por usuário na app (setting `app.current_user_id` por
   transação) — com FORCE e sem policies corretas, a própria app é barrada.
3. Tabela nova criada por migration: habilitar RLS nela na mesma migration
   e revogar grants de `anon`/`authenticated` (copiar o padrão da
   migration `20261211000003`).
4. Conferência periódica no Supabase: **Database → Tables** mostra o
   status de RLS por tabela; o advisor de segurança do Supabase também
   aponta tabela pública sem RLS.

## Resíduo conhecido

As policies antigas permissivas continuam existindo nas 4 tabelas
originais. Com os grants revogados elas não são exploráveis via
PostgREST, mas se um dia os grants forem reabertos por engano, elas
não protegerão. Limpeza futura sugerida (migration própria, com teste):
remover essas policies, deixando default-deny em tudo, já que a app
(dona) não depende delas.
