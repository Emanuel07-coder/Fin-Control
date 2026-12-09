-- Vínculo entre ocorrências de uma mesma recorrência
ALTER TABLE "transactions" ADD COLUMN "recurrenceGroupId" TEXT;
ALTER TABLE "transactions" ADD COLUMN "recurrenceIndex" INTEGER;
CREATE INDEX "transactions_userId_date_idx" ON "transactions"("userId", "date");
CREATE INDEX "transactions_recurrenceGroupId_idx" ON "transactions"("recurrenceGroupId");
CREATE INDEX "budgets_userId_month_idx" ON "budgets"("userId", "month");
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");

-- Categorias padrão (userId NULL) não podem duplicar por nome.
-- A constraint única composta não cobre NULLs no PostgreSQL.
CREATE UNIQUE INDEX "categories_default_name_unique" ON "categories"("name") WHERE "userId" IS NULL;

-- Refresh tokens antigos estavam em texto puro; a aplicação agora guarda
-- apenas o hash SHA-256. Invalida sessões antigas para não manter tokens
-- puros no banco (usuários fazem login novamente uma vez).
DELETE FROM "refresh_tokens";
