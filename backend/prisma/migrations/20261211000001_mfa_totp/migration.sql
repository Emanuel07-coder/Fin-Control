-- MFA TOTP opcional (aditivo): segredo cifrado em repouso (AES-256-GCM,
-- chave derivada de JWT_REFRESH_SECRET), instante de ativação e último
-- contador usado (anti-replay). Usuários existentes ficam com MFA desligado.
ALTER TABLE "users" ADD COLUMN "totpSecretEncrypted" TEXT;
ALTER TABLE "users" ADD COLUMN "totpEnabledAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "totpLastUsedCounter" INTEGER;
