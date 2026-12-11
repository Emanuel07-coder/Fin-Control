import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';

interface CustomAxiosRequestConfig extends InternalAxiosRequestConfig { _retry?: boolean }

// Access token e CSRF vivem só em memória. O refresh token fica apenas no
// cookie HttpOnly e nunca é exposto ao JavaScript.
let accessToken: string | null = null;
let csrfToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export const setTokens = (access: string | null): void => { accessToken = access; };
export const setCsrfToken = (token: string | null): void => { csrfToken = token; };
export const getAccessToken = (): string | null => accessToken;
export const getCsrfToken = (): string | null => csrfToken;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken && config.headers) config.headers.Authorization = `Bearer ${accessToken}`;
  const method = (config.method ?? 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method) && csrfToken && config.headers) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

/** Renova a sessão pelo cookie HttpOnly. Chamadas concorrentes compartilham
 *  a mesma promessa, evitando fila/deadlock e rotações duplicadas. */
export const refreshSession = (): Promise<string> => {
  if (!refreshPromise) {
    refreshPromise = api.post('/auth/refresh', {})
      .then((response) => {
        const data = response.data?.data;
        const newAccess = data?.tokens?.accessToken || data?.accessToken;
        if (!newAccess) throw new Error('Resposta de refresh inválida');
        setTokens(newAccess);
        setCsrfToken(data?.csrfToken ?? null);
        return newAccess as string;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password', '/auth/verify-email'];
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const original = error.config as CustomAxiosRequestConfig | undefined;
    const url = original?.url ?? '';
    if (!original || error.response?.status !== 401 || original._retry ||
        AUTH_PATHS.some((path) => url.includes(path))) {
      return Promise.reject(error);
    }
    original._retry = true;
    try {
      const token = await refreshSession();
      if (original.headers) original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (refreshError) {
      setTokens(null);
      setCsrfToken(null);
      return Promise.reject(refreshError);
    }
  },
);

export default api;
