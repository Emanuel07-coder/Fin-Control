-- Tipo de categoria (receita/despesa/ambos), aditivo com backfill por nome.
CREATE TYPE "CategoryType" AS ENUM ('INCOME', 'EXPENSE', 'BOTH');
ALTER TABLE "categories" ADD COLUMN "type" "CategoryType" NOT NULL DEFAULT 'EXPENSE';
UPDATE "categories" SET "type" = 'INCOME'
  WHERE lower("name") IN ('salário', 'salario', 'presentes', 'presente', 'renda', 'receita', 'receitas');
UPDATE "categories" SET "type" = 'BOTH'
  WHERE lower("name") IN ('outros', 'outro');
