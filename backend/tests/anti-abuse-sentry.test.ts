import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  loginRetryAfterSeconds,
  reserveLoginAttempt,
  recordLoginFailure,
  recordLoginSuccess,
  tryConsumeForgotPassword,
  loginThrottle,
  forgotPasswordLimiter,
  isRedisAntiAbuseEnabled,
} from '../src/utils/antiAbuse';
import { parseSentryDsn, scrubSentryText, captureException, isSentryEnabled } from '../src/utils/sentry';

const ENV_KEYS = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'SENTRY_DSN'] as const;
const savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  loginThrottle.clear();
  forgotPasswordLimiter.clear();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('anti-abuso sem Redis configurado (fallback memória)', () => {
  it('usa a memória e não chama fetch', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('não deveria chamar');
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(isRedisAntiAbuseEnabled()).toBe(false);
    for (let i = 0; i < 5; i += 1) await recordLoginFailure('ana@example.com');
    expect(await loginRetryAfterSeconds('ana@example.com')).toBeGreaterThan(0);
    await recordLoginSuccess('ana@example.com');
    expect(await loginRetryAfterSeconds('ana@example.com')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reserva fecha a rajada paralela: só 5 vagas por conta', async () => {
    const reservations = await Promise.all(
      Array.from({ length: 30 }, () => reserveLoginAttempt('rajada@example.com')),
    );
    const granted = reservations.filter((r) => r.retryAfterSeconds === null);
    const refused = reservations.filter((r) => r.retryAfterSeconds !== null);
    expect(granted).toHaveLength(5);
    expect(refused).toHaveLength(25);
    // Liberar uma vaga abre exatamente uma nova.
    await granted[0].release();
    const extra = await reserveLoginAttempt('rajada@example.com');
    expect(extra.retryAfterSeconds).toBeNull();
    const blocked = await reserveLoginAttempt('rajada@example.com');
    expect(blocked.retryAfterSeconds).not.toBeNull();
    await Promise.all([...granted.slice(1), extra].map((r) => r.release()));
  });

  it('falhas já registradas reduzem as vagas da rajada', async () => {
    for (let i = 0; i < 4; i += 1) await recordLoginFailure('quase@example.com');
    const first = await reserveLoginAttempt('quase@example.com');
    expect(first.retryAfterSeconds).toBeNull();
    const second = await reserveLoginAttempt('quase@example.com');
    expect(second.retryAfterSeconds).not.toBeNull();
    await first.release();
  });

  it('forgot: teto de 3/hora na memória', async () => {
    expect(await tryConsumeForgotPassword('ana@example.com')).toBe(true);
    expect(await tryConsumeForgotPassword('ana@example.com')).toBe(true);
    expect(await tryConsumeForgotPassword('ana@example.com')).toBe(true);
    expect(await tryConsumeForgotPassword('ana@example.com')).toBe(false);
  });
});

describe('anti-abuso com Upstash configurado', () => {
  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token-de-teste';
  });

  it('chama o REST com chave hasheada, sem e-mail em claro', async () => {
    const bodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(init.body);
        return { ok: true, status: 200, json: async () => ({ result: 1 }) };
      }),
    );
    expect(isRedisAntiAbuseEnabled()).toBe(true);
    expect(await tryConsumeForgotPassword('ana@example.com')).toBe(true);
    expect(bodies.join(' ')).not.toContain('ana@example.com');
    expect(bodies.join(' ')).toContain('fc:forgot:');
  });

  it('falha do Redis cai para a memória sem lançar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('rede fora');
      }),
    );
    for (let i = 0; i < 5; i += 1) await recordLoginFailure('bia@example.com');
    // A trava da memória assumiu durante a falha.
    expect(await loginRetryAfterSeconds('bia@example.com')).toBeGreaterThan(0);
    expect(await tryConsumeForgotPassword('bia@example.com')).toBe(true);
  });

  it('HTTP de erro do Redis também cai para a memória', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );
    await expect(recordLoginFailure('caio@example.com')).resolves.toBeUndefined();
    await expect(recordLoginSuccess('caio@example.com')).resolves.toBeUndefined();
  });
});

describe('Sentry backend opcional', () => {
  it('sem DSN não envia nada', () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    expect(isSentryEnabled()).toBe(false);
    captureException(new Error('boom'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parse de DSN válido e inválido', () => {
    expect(parseSentryDsn('https://abc123@o42.ingest.us.sentry.io/987')).toEqual({
      publicKey: 'abc123',
      host: 'o42.ingest.us.sentry.io',
      projectId: '987',
    });
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn(undefined)).toBeNull();
    expect(parseSentryDsn('não-é-url')).toBeNull();
    expect(parseSentryDsn('https://o42.ingest.sentry.io/sem-projeto')).toBeNull();
  });

  it('higieniza e-mail, números longos e query string', () => {
    const scrubbed = scrubSentryText(
      'falha para ana@example.com valor 1.234,56 em /reset?token=segredo123',
    );
    expect(scrubbed).not.toContain('ana@example.com');
    expect(scrubbed).not.toContain('1.234,56');
    expect(scrubbed).not.toContain('segredo123');
  });

  it('com DSN envia envelope sem PII', async () => {
    process.env.SENTRY_DSN = 'https://abc123@o42.ingest.us.sentry.io/987';
    const calls: { url: string; body: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: { body: string }) => {
        calls.push({ url, body: init.body });
        return { ok: true, status: 200 };
      }),
    );
    captureException(new Error('erro de ana@example.com'), {
      requestId: 'req-1',
      method: 'POST',
      path: '/api/transactions?token=segredo',
      status: 500,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://o42.ingest.us.sentry.io/api/987/envelope/');
    expect(calls[0].body).not.toContain('ana@example.com');
    expect(calls[0].body).not.toContain('segredo');
    expect(calls[0].body).toContain('/api/transactions');
  });
});
