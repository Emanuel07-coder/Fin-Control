/**
 * Captura de erros opcional no Sentry, via envelope HTTP manual (sem SDK:
 * nada novo no build e nenhum comportamento surpresa).
 *
 * Só envia se SENTRY_DSN estiver definido. Privacidade primeiro: nada de
 * corpo/headers/query/e-mail/dado financeiro; a mensagem do erro é
 * higienizada (e-mails, sequências longas de dígitos e query strings fora)
 * e o stack vai só com nome de função/arquivo/linha. Falha de envio é
 * silenciosa — observabilidade nunca derruba a requisição.
 */
import crypto from 'node:crypto';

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

export const isSentryEnabled = (): boolean => parseSentryDsn(process.env.SENTRY_DSN) !== null;

/** Remove o que pode ser PII/dado financeiro de um texto livre. */
export const scrubSentryText = (text: string): string =>
  text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/([?&][^=\s&]+)=[^\s&]*/g, '$1=[redacted]')
    .replace(/\b\d[\d.,/-]{5,}\d\b/g, '[number]')
    .slice(0, 300);

interface StackFrame {
  filename: string;
  function: string;
  lineno?: number;
}

const stackFrames = (err: Error): StackFrame[] => {
  if (!err.stack) return [];
  const frames: StackFrame[] = [];
  for (const line of err.stack.split('\n').slice(1, 31)) {
    const match = line.match(/at\s+(?:(.+?)\s+\()?(.+?):(\d+):\d+\)?$/);
    if (!match) continue;
    const file = match[2].split(/[\\/]/).pop() ?? 'unknown';
    frames.push({
      filename: file,
      function: (match[1] ?? '<anonymous>').slice(0, 120),
      lineno: Number(match[3]),
    });
  }
  return frames.reverse(); // Sentry espera do mais antigo ao mais recente
};

export interface SentryContext {
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
}

/**
 * Envia um erro inesperado ao Sentry (fire-and-forget). Sem DSN, não faz
 * nada. Nunca lança.
 */
export const captureException = (err: Error, context: SentryContext = {}): void => {
  const dsn = parseSentryDsn(process.env.SENTRY_DSN);
  if (!dsn) return;

  const eventId = crypto.randomBytes(16).toString('hex');
  const event = {
    event_id: eventId,
    timestamp: new Date().toISOString(),
    platform: 'node',
    level: 'error',
    environment: process.env.NODE_ENV ?? 'development',
    exception: {
      values: [
        {
          type: err.name || 'Error',
          value: scrubSentryText(err.message || ''),
          stacktrace: { frames: stackFrames(err) },
        },
      ],
    },
    tags: {
      ...(context.method ? { method: context.method } : {}),
      ...(context.status ? { status: String(context.status) } : {}),
    },
    extra: {
      ...(context.requestId ? { requestId: context.requestId } : {}),
      // Só o caminho, sem query string (pode conter token).
      ...(context.path ? { path: context.path.split('?')[0] } : {}),
    },
  };

  const envelope = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: process.env.SENTRY_DSN }),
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
    signal: AbortSignal.timeout(3000),
  }).catch(() => {
    // Silencioso de propósito.
  });
};

