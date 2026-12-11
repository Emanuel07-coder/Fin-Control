import crypto from 'node:crypto';

/**
 * TOTP (RFC 6238) implementado com node:crypto: HMAC-SHA1, passo de 30 s,
 * 6 dígitos, janela de tolerância de ±1 passo. Sem dependência nova.
 *
 * O segredo nunca é gravado em claro: AES-256-GCM com chave derivada via
 * HKDF-SHA256 da env existente JWT_REFRESH_SECRET (salt/info próprios, para
 * não reutilizar a chave de assinatura diretamente). Consequência operacional:
 * rotacionar JWT_REFRESH_SECRET invalida os segredos TOTP gravados (usuários
 * com MFA precisariam reativar) — ver docs/runbook-backup.md.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export const base32Encode = (buffer: Buffer): string => {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
};

export const base32Decode = (input: string): Buffer => {
  const cleaned = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error('Segredo TOTP em base32 inválido');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
};

/** Segredo novo: 20 bytes aleatórios (160 bits), em base32 sem padding. */
export const generateTotpSecret = (): string => base32Encode(crypto.randomBytes(20));

export const totpCounterFor = (timeMs: number): number =>
  Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS);

export const totpCodeForCounter = (secretBase32: string, counter: number): string => {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto
    .createHmac('sha1', base32Decode(secretBase32))
    .update(counterBuffer)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
};

export const currentTotpCode = (secretBase32: string, timeMs: number = Date.now()): string =>
  totpCodeForCounter(secretBase32, totpCounterFor(timeMs));

/**
 * Verifica um código com janela ±1 passo e anti-replay: códigos de um
 * contador <= lastUsedCounter são recusados (mesmo código não entra 2x).
 * Retorna o contador aceito (para persistir) ou null se inválido.
 */
export const verifyTotpCode = (
  secretBase32: string,
  code: string,
  options: { timeMs?: number; lastUsedCounter?: number | null } = {},
): number | null => {
  const normalized = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  const current = totpCounterFor(options.timeMs ?? Date.now());
  for (const counter of [current - 1, current, current + 1]) {
    if (options.lastUsedCounter != null && counter <= options.lastUsedCounter) continue;
    const expected = totpCodeForCounter(secretBase32, counter);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) {
      return counter;
    }
  }
  return null;
};

export const buildOtpauthUri = (email: string, secretBase32: string): string => {
  const issuer = 'FinControl';
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
};

// ---------------------------------------------------------------------------
// Cifra do segredo em repouso (AES-256-GCM)
// ---------------------------------------------------------------------------

const deriveKey = (): Buffer => {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (!secret) throw new Error('JWT_REFRESH_SECRET não configurada');
  return Buffer.from(
    crypto.hkdfSync('sha256', secret, 'fincontrol-totp-v1', 'totp-secret-encryption', 32),
  );
};

/** Formato gravado: v1:<iv base64>:<authTag base64>:<ciphertext base64> */
export const encryptTotpSecret = (secretBase32: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(':');
};

export const decryptTotpSecret = (stored: string): string => {
  const [version, ivB64, tagB64, dataB64] = stored.split(':');
  if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64) {
    throw new Error('Segredo TOTP gravado em formato desconhecido');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveKey(),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};
