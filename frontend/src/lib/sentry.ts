/**
 * Captura de erros opcional no Sentry, via envelope HTTP manual (sem SDK:
 * bundle intacto e nenhum script externo, compatível com a CSP).
 *
 * Só envia se VITE_SENTRY_DSN estiver definido no build. Privacidade:
 * nada de corpo de requisição, e-mail ou dado financeiro; a URL vai sem
 * query string (links de reset/verificação carregam token nela) e a
 * mensagem é higienizada. Falha de envio é silenciosa.
 */

interface SentryDsn {
  publicKey: string;
  host: string;
  projectId: string;
}

export const parseSentryDsn = (dsn: string | undefined): SentryDsn | null => {
  if (!dsn?.trim()) return null;
  try {
    const url = new URL(dsn.trim());
    const projectId = url.pathname.replace(/^\/+/, '');
    if (!url.username || !url.host || !/^\d+$/.test(projectId)) return null;
    return { publicKey: url.username, host: url.host, projectId };
  } catch {
    return null;
  }
};

export const scrubSentryText = (text: string): string =>
  text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/([?&][^=\s&]+)=[^\s&]*/g, '$1=[redacted]')
    .replace(/\b\d[\d.,/-]{5,}\d\b/g, '[number]')
    .slice(0, 300);

const randomEventId = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

/** Envia um erro ao Sentry se houver DSN; sem DSN, não faz nada. Nunca lança. */
export const captureFrontendException = (
  error: unknown,
  dsnValue: string | undefined = import.meta.env.VITE_SENTRY_DSN as string | undefined,
): void => {
  const dsn = parseSentryDsn(dsnValue);
  if (!dsn) return;
  try {
    const err = error instanceof Error ? error : new Error(scrubSentryText(String(error)));
    const eventId = randomEventId();
    const event = {
      event_id: eventId,
      timestamp: new Date().toISOString(),
      platform: 'javascript',
      level: 'error',
      environment: import.meta.env.MODE,
      exception: {
        values: [
          {
            type: err.name || 'Error',
            value: scrubSentryText(err.message || ''),
          },
        ],
      },
      request: {
        // Origem + caminho, sem query string nem hash (token de e-mail).
        url: `${window.location.origin}${window.location.pathname}`,
      },
    };
    const envelope = [
      JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: dsnValue }),
      JSON.stringify({ type: 'event' }),
      JSON.stringify(event),
    ].join('\n');
    void fetch(`https://${dsn.host}/api/${dsn.projectId}/envelope/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=fincontrol-manual/1.0, sentry_key=${dsn.publicKey}`,
      },
      body: envelope,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Silencioso de propósito.
  }
};

let initialized = false;

/** Liga os listeners globais de erro, somente se houver DSN no build. */
export const initFrontendErrorCapture = (): void => {
  if (initialized) return;
  if (!parseSentryDsn(import.meta.env.VITE_SENTRY_DSN as string | undefined)) return;
  initialized = true;
  window.addEventListener('error', (event) => {
    captureFrontendException(event.error ?? new Error(event.message));
  });
  window.addEventListener('unhandledrejection', (event) => {
    captureFrontendException(event.reason);
  });
};
