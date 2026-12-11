-- Deduplicação de importação de extrato (aditivo): fingerprint SHA-256
-- gravado só nas linhas criadas pela importação em lote.
-- Linhas existentes/manuais ficam NULL; no Postgres NULLs não colidem em
-- índice único, então o índice abaixo equivale a um índice parcial
-- "WHERE importFingerprint IS NOT NULL" e não quebra dados existentes.
-- A checagem em aplicação continua cobrindo linhas antigas sem fingerprint;
-- o índice fecha a corrida entre duas importações simultâneas.
ALTER TABLE "transactions" ADD COLUMN "importFingerprint" TEXT;
CREATE UNIQUE INDEX "transactions_userId_importFingerprint_key"
  ON "transactions"("userId", "importFingerprint");
