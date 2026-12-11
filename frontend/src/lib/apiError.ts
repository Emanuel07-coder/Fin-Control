import { AxiosError } from 'axios';

interface ApiErrorBody {
  error?: unknown;
  message?: unknown;
  code?: unknown;
  details?: Array<{ message?: unknown }>;
}

const bodyOf = (err: unknown): ApiErrorBody | undefined => {
  if (err instanceof AxiosError) {
    const data = err.response?.data as ApiErrorBody | undefined;
    return data && typeof data === 'object' ? data : undefined;
  }
  return undefined;
};

/**
 * Extrai a mensagem de erro enviada pelo backend (ex.: o 403 de
 * "verifique seu e-mail" nas escritas) para exibição ao usuário.
 * Sem isso, os catches das páginas só registravam no console e a
 * mensagem nunca aparecia na tela.
 */
export const getApiErrorMessage = (err: unknown, fallback: string): string => {
  const body = bodyOf(err);
  if (typeof body?.error === 'string' && body.error.trim()) return body.error;
  if (typeof body?.message === 'string' && body.message.trim()) return body.message;
  const detail = body?.details?.[0]?.message;
  if (typeof detail === 'string' && detail.trim()) return detail;
  return fallback;
};

/**
 * Versão para respostas blob (exportação): quando o backend recusa,
 * o corpo de erro JSON chega como Blob e precisa ser lido antes.
 */
export const getBlobApiErrorMessage = async (
  err: unknown,
  fallback: string,
): Promise<string> => {
  const data: unknown = err instanceof AxiosError ? err.response?.data : undefined;
  if (data instanceof Blob || (data !== null && typeof data === 'object' && 'size' in data && 'type' in data)) {
    try {
      const blob = data as Blob;
      const text =
        typeof blob.text === 'function'
          ? await blob.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(reader.error);
              reader.readAsText(blob);
            });
      const parsed = JSON.parse(text) as ApiErrorBody;
      if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error;
      if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message;
    } catch {
      // Corpo não-JSON: usa o fallback abaixo.
    }
    return fallback;
  }
  return getApiErrorMessage(err, fallback);
};

/** Backend exige código TOTP no login: 401 com code MFA_REQUIRED (ou erro citando MFA). */
export const isMfaRequiredError = (err: unknown): boolean => {
  if (!(err instanceof AxiosError) || err.response?.status !== 401) return false;
  const body = bodyOf(err);
  if (body?.code === 'MFA_REQUIRED') return true;
  const text = [body?.error, body?.message]
    .filter((v): v is string => typeof v === 'string')
    .join(' ');
  return /mfa|totp|dois fatores|autenticador/i.test(text);
};
