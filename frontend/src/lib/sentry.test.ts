import { describe, it, expect, afterEach, vi } from 'vitest';
import { parseSentryDsn, scrubSentryText, captureFrontendException } from './sentry';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Sentry frontend opcional', () => {
  it('sem DSN não envia nada', () => {
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    captureFrontendException(new Error('boom'), undefined);
    captureFrontendException(new Error('boom'), '');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parse de DSN válido e inválido', () => {
    expect(parseSentryDsn('https://abc123@o42.ingest.de.sentry.io/987')).toEqual({
      publicKey: 'abc123',
      host: 'o42.ingest.de.sentry.io',
      projectId: '987',
    });
    expect(parseSentryDsn('lixo')).toBeNull();
    expect(parseSentryDsn(undefined)).toBeNull();
  });

  it('higieniza e-mail e token de query', () => {
    const scrubbed = scrubSentryText('ana@example.com /verify-email?token=segredo');
    expect(scrubbed).not.toContain('ana@example.com');
    expect(scrubbed).not.toContain('segredo');
  });

  it('com DSN envia envelope sem query string nem PII', () => {
    const calls: { url: string; body: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: { body: string }) => {
        calls.push({ url, body: init.body });
        return { ok: true, status: 200 };
      }),
    );
    window.history.replaceState({}, '', '/reset-password?token=segredo123');
    captureFrontendException(
      new Error('falha de ana@example.com'),
      'https://abc123@o42.ingest.us.sentry.io/987',
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://o42.ingest.us.sentry.io/api/987/envelope/');
    expect(calls[0].body).not.toContain('ana@example.com');
    expect(calls[0].body).not.toContain('segredo123');
    expect(calls[0].body).toContain('/reset-password');
    window.history.replaceState({}, '', '/');
  });
});
