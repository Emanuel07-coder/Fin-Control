-- Normalização de e-mail (trim + lowercase) nos usuários existentes.
-- A aplicação passou a normalizar em register/login/forgot; esta migration
-- alinha os dados antigos para o login continuar encontrando a conta.
--
-- Segurança: só normaliza onde NÃO gera colisão com outro usuário que já
-- tenha o e-mail normalizado. Se existirem duas contas que só diferem por
-- caixa/espaços (ex.: "Ana@x.com" e "ana@x.com"), a segunda permanece como
-- está (colisão residual) e precisa de resolução manual: identificar com
--   SELECT lower(trim(email)), count(*) FROM users
--   GROUP BY 1 HAVING count(*) > 1;
-- e fundir/renomear as contas duplicadas antes de reaplicar o UPDATE.
UPDATE "users" AS u
SET "email" = lower(trim(u."email"))
WHERE u."email" <> lower(trim(u."email"))
  AND NOT EXISTS (
    SELECT 1
    FROM "users" AS other
    WHERE other."id" <> u."id"
      AND lower(trim(other."email")) = lower(trim(u."email"))
  );
