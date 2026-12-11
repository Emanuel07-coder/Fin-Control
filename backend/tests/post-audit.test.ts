import { describe, it, expect, beforeAll, vi } from 'vitest';
import { normalizeEmail } from '../src/utils/emailAddress';
import { registerSchema, loginSchema, forgotPasswordSchema } from '../src/utils/schemas';
import { LoginThrottle, ForgotPasswordLimiter, LOGIN_MAX_FAILURES } from '../src/utils/antiAbuse';
import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  totpCodeForCounter,
  currentTotpCode,
  verifyTotpCode,
  buildOtpauthUri,
  encryptTotpSecret,
  decryptTotpSecret,
} from '../src/utils/totp';
import { csrfProtection } from '../src/middleware/csrf';
import { requireVerifiedEmail } from '../src/middleware/requireVerifiedEmail';
import { importFingerprintFor } from '../src/utils/importFingerprint';

// requireVerifiedEmail consulta o banco só quando o middleware de auth não
// anexou emailVerifiedAt; nestes testes ele sempre anexa.
vi.mock('../src/config/database', () => ({
  default: { user: { findUnique: vi.fn(async () => null) } },
}));

describe('normalização de e-mail', () => {
  it('trim + lowercase', () => {
    expect(normalizeEmail('  Ana.Silva@Example.COM ')).toBe('ana.silva@example.com');
  });

  it('schemas normalizam register/login/forgot', () => {
    const reg = registerSchema.parse({
      name: 'Ana',
      email: ' ANA@Test.com ',
      password: 'senha-forte-123',
      acceptedTerms: true,
    });
    expect(reg.email).toBe('ana@test.com');
    expect(loginSchema.parse({ email: 'ANA@Test.com', password: 'senha-123' }).email).toBe('ana@test.com');
    expect(forgotPasswordSchema.parse({ email: ' Ana@Test.com' }).email).toBe('ana@test.com');
  });

  it('acceptedTerms é obrigatório no register', () => {
    const base = { name: 'Ana', email: 'ana@test.com', password: 'senha-forte-123' };
    expect(() => registerSchema.parse(base)).toThrow();
    expect(() => registerSchema.parse({ ...base, acceptedTerms: false })).toThrow();
    expect(registerSchema.parse({ ...base, acceptedTerms: true }).acceptedTerms).toBe(true);
  });

  it('login aceita totpCode de 6 dígitos e rejeita formato errado', () => {
    expect(
      loginSchema.parse({ email: 'ana@test.com', password: 'senha-123', totpCode: '123456' }).totpCode,
    ).toBe('123456');
    expect(() =>
      loginSchema.parse({ email: 'ana@test.com', password: 'senha-123', totpCode: '12345' }),
    ).toThrow();
  });
});

describe('CSRF nas rotas isentas (X-Requested-With)', () => {
  const run = (req: never) =>
    new Promise<{ statusCode?: number; code?: string } | undefined>((resolve) =>
      csrfProtection(req, {} as never, resolve as never),
    );
  const exemptPaths = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/refresh',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/verify-email',
  ];

  it.each(exemptPaths)('%s sem X-Requested-With = 403', async (path) => {
    const err = await run({ method: 'POST', path, headers: {} } as never);
    expect(err?.statusCode).toBe(403);
    expect(err?.code).toBe('CSRF_HEADER_REQUIRED');
  });

  it.each(exemptPaths)('%s com X-Requested-With passa', async (path) => {
    const err = await run({
      method: 'POST',
      path,
      headers: { 'x-requested-with': 'XMLHttpRequest' },
    } as never);
    expect(err).toBeUndefined();
  });
});

describe('anti-abuso por conta', () => {
  it('trava progressiva de login: 5 falhas bloqueiam, dobra na reincidência, sucesso zera', () => {
    let now = 1_000_000;
    const throttle = new LoginThrottle(() => now);
    const email = 'ana@test.com';

    for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i++) throttle.recordFailure(email);
    expect(throttle.retryAfterSeconds(email)).toBeNull();

    throttle.recordFailure(email); // 5ª falha
    expect(throttle.retryAfterSeconds(email)).toBe(60);

    now += 61_000; // bloqueio expira
    expect(throttle.retryAfterSeconds(email)).toBeNull();

    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) throttle.recordFailure(email);
    expect(throttle.retryAfterSeconds(email)).toBe(120); // dobrou

    now += 121_000;
    throttle.recordSuccess(email);
    for (let i = 0; i < LOGIN_MAX_FAILURES - 1; i++) throttle.recordFailure(email);
    expect(throttle.retryAfterSeconds(email)).toBeNull();
  });

  it('forgot: no máximo 3 por hora por e-mail', () => {
    let now = 5_000_000;
    const limiter = new ForgotPasswordLimiter(() => now);
    expect(limiter.tryConsume('ana@test.com')).toBe(true);
    expect(limiter.tryConsume('ana@test.com')).toBe(true);
    expect(limiter.tryConsume('ana@test.com')).toBe(true);
    expect(limiter.tryConsume('ana@test.com')).toBe(false);
    expect(limiter.tryConsume('outra@test.com')).toBe(true);
    now += 60 * 60 * 1000 + 1;
    expect(limiter.tryConsume('ana@test.com')).toBe(true);
  });
});

describe('TOTP (RFC 6238)', () => {
  // Vetor da RFC: segredo ASCII "12345678901234567890", T=59s -> 94287082 (8 dígitos)
  const rfcSecret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));

  it('base32 ida e volta', () => {
    expect(rfcSecret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(rfcSecret).toString('ascii')).toBe('12345678901234567890');
  });

  it('código confere com o vetor da RFC (6 dígitos)', () => {
    expect(totpCodeForCounter(rfcSecret, 1)).toBe('287082');
  });

  it('verifica com janela ±1 e anti-replay por contador', () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const code = currentTotpCode(secret, now);
    const counter = verifyTotpCode(secret, code, { timeMs: now });
    expect(counter).not.toBeNull();
    // Mesmo código de novo (replay) é recusado.
    expect(
      verifyTotpCode(secret, code, { timeMs: now, lastUsedCounter: counter }),
    ).toBeNull();
    // Código errado / formato errado.
    expect(verifyTotpCode(secret, '000000', { timeMs: now })).toBeNull();
    expect(verifyTotpCode(secret, '12345', { timeMs: now })).toBeNull();
    // Janela: código do passo anterior ainda vale no passo atual.
    const previousCode = currentTotpCode(secret, now - 30_000);
    expect(verifyTotpCode(secret, previousCode, { timeMs: now })).not.toBeNull();
  });

  it('otpauth URI contém segredo, issuer e parâmetros', () => {
    const uri = buildOtpauthUri('ana@test.com', rfcSecret);
    expect(uri.startsWith('otpauth://totp/FinControl%3Aana%40test.com?')).toBe(true);
    expect(uri).toContain(`secret=${rfcSecret}`);
    expect(uri).toContain('issuer=FinControl');
    expect(uri).toContain('digits=6');
    expect(uri).toContain('period=30');
  });

  describe('cifra do segredo em repouso', () => {
    beforeAll(() => {
      process.env.JWT_REFRESH_SECRET = 'segredo-de-teste-para-derivar-chave';
    });

    it('AES-256-GCM: ida e volta, sem o segredo em claro no valor gravado', () => {
      const secret = generateTotpSecret();
      const stored = encryptTotpSecret(secret);
      expect(stored.startsWith('v1:')).toBe(true);
      expect(stored).not.toContain(secret);
      expect(decryptTotpSecret(stored)).toBe(secret);
      // IV aleatório: cifrar de novo gera valor diferente.
      expect(encryptTotpSecret(secret)).not.toBe(stored);
    });

    it('valor adulterado falha na autenticação do GCM', () => {
      const stored = encryptTotpSecret(generateTotpSecret());
      const parts = stored.split(':');
      parts[3] = Buffer.from('adulterado').toString('base64');
      expect(() => decryptTotpSecret(parts.join(':'))).toThrow();
    });
  });
});

describe('requireVerifiedEmail', () => {
  const run = (req: never) =>
    new Promise<{ statusCode?: number; code?: string } | undefined>((resolve) => {
      void requireVerifiedEmail(req, {} as never, resolve as never);
    });

  it('bloqueia escrita sem e-mail verificado (403 EMAIL_NOT_VERIFIED)', async () => {
    const err = await run({
      method: 'POST',
      user: { userId: 'u1', emailVerifiedAt: null },
    } as never);
    expect(err?.statusCode).toBe(403);
    expect(err?.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('libera leitura sem verificação e escrita com verificação', async () => {
    expect(
      await run({ method: 'GET', user: { userId: 'u1', emailVerifiedAt: null } } as never),
    ).toBeUndefined();
    expect(
      await run({
        method: 'DELETE',
        user: { userId: 'u1', emailVerifiedAt: new Date() },
      } as never),
    ).toBeUndefined();
  });
});

describe('fingerprint de importação', () => {
  const tx = {
    date: '2026-12-01T12:00:00.000Z',
    type: 'EXPENSE',
    amount: 1500,
    description: 'Mercado São João',
  };

  it('determinístico e insensível a caixa/acento da descrição', () => {
    const a = importFingerprintFor('user-1', tx);
    const b = importFingerprintFor('user-1', { ...tx, description: 'mercado sao joao' });
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(b);
  });

  it('difere por usuário, valor e dia', () => {
    const base = importFingerprintFor('user-1', tx);
    expect(importFingerprintFor('user-2', tx)).not.toBe(base);
    expect(importFingerprintFor('user-1', { ...tx, amount: 1501 })).not.toBe(base);
    expect(importFingerprintFor('user-1', { ...tx, date: '2026-12-02T12:00:00.000Z' })).not.toBe(base);
  });
});
