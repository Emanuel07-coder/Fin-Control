import crypto from 'node:crypto';

/** Descrição normalizada para deduplicação: sem acento, minúscula, trim. */
export const normalizeDescription = (value?: string | null): string =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/**
 * Fingerprint de deduplicação da importação: SHA-256 de
 * userId|dia|tipo|valor|descrição-normalizada. Gravado só nas linhas
 * criadas pela importação em lote; índice único (userId, importFingerprint)
 * no banco impede duplicar mesmo com duas importações simultâneas
 * (linhas manuais têm fingerprint NULL e NULLs não colidem no Postgres).
 */
export const importFingerprintFor = (
  userId: string,
  tx: { date: Date | string; type: string; amount: number; description?: string | null },
): string =>
  crypto
    .createHash('sha256')
    .update(
      `${userId}|${new Date(tx.date).toISOString().slice(0, 10)}|${tx.type}|${tx.amount}|${normalizeDescription(tx.description)}`,
    )
    .digest('hex');
