import crypto from 'node:crypto';

/**
 * Anti-abuso por conta. Padrão: memória do processo; com
 * UPSTASH_REDIS_REST_URL/TOKEN definidos, store compartilhado no Redis
 * (ver fachada assíncrona no fim do arquivo).
 *
 * Limitações assumidas e documentadas:
 * - Estado por processo: reinício do servidor zera as travas e, se um dia
 *   houver múltiplas instâncias, cada uma terá sua contagem (o limite
 *   efetivo multiplica pelo nº de instâncias). Para o deploy atual
 *   (1 instância no Render) isso é suficiente como camada extra sobre o
 *   rate limit por IP; migrar para Redis/banco se escalar horizontalmente.
 * - Mapas com teto de entradas e expiração para não virar vazamento de
 *   memória sob ataque com e-mails aleatórios.
 */

const MAX_ENTRIES = 10_000;

const pruneOldest = <V>(map: Map<string, V>): void => {
  while (map.size > MAX_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
};

interface LoginState {
  failures: number;
  /** Quantos bloqueios já ocorreram (para o crescimento exponencial). */
  locks: number;
  lockedUntil: number;
  updatedAt: number;
}

export const LOGIN_MAX_FAILURES = 5;
const LOGIN_BASE_LOCK_MS = 60 * 1000; // 1 min, dobra a cada novo bloqueio
const LOGIN_MAX_LOCK_MS = 60 * 60 * 1000; // teto de 1 h
const LOGIN_STATE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Trava progressiva de login por e-mail normalizado:
 * 5 falhas consecutivas -> bloqueio de 1 min; reincidência dobra
 * (2, 4, 8, ... até 60 min). Sucesso zera o contador.
 */
export class LoginThrottle {
  private states = new Map<string, LoginState>();

  constructor(private now: () => number = Date.now) {}

  /** Segundos restantes de bloqueio, ou null se liberado. */
  retryAfterSeconds(email: string): number | null {
    const state = this.states.get(email);
    if (!state) return null;
    const remaining = state.lockedUntil - this.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : null;
  }

  recordFailure(email: string): void {
    const now = this.now();
    let state = this.states.get(email);
    if (!state || now - state.updatedAt > LOGIN_STATE_TTL_MS) {
      state = { failures: 0, locks: 0, lockedUntil: 0, updatedAt: now };
    }
    state.failures += 1;
    state.updatedAt = now;
    if (state.failures >= LOGIN_MAX_FAILURES) {
      const lockMs = Math.min(LOGIN_BASE_LOCK_MS * 2 ** state.locks, LOGIN_MAX_LOCK_MS);
      state.lockedUntil = now + lockMs;
      state.locks += 1;
      state.failures = 0;
    }
    // Reinsere para manter ordem de recência (poda dos mais antigos).
    this.states.delete(email);
    this.states.set(email, state);
    pruneOldest(this.states);
  }

  recordSuccess(email: string): void {
    this.states.delete(email);
  }

  clear(): void {
    this.states.clear();
  }
}

export const FORGOT_MAX_PER_HOUR = 3;
const FORGOT_WINDOW_MS = 60 * 60 * 1000;

/** Limite de pedidos de recuperação por e-mail (janela deslizante de 1 h). */
export class ForgotPasswordLimiter {
  private hits = new Map<string, number[]>();

  constructor(private now: () => number = Date.now) {}

  /**
   * Registra uma tentativa e diz se ela pode disparar e-mail.
   * O chamador deve responder sempre a mensagem genérica, mesmo
   * quando isto retorna false (anti-enumeração/anti-spam silencioso).
   */
  tryConsume(email: string): boolean {
    const now = this.now();
    const recent = (this.hits.get(email) ?? []).filter((t) => now - t < FORGOT_WINDOW_MS);
    if (recent.length >= FORGOT_MAX_PER_HOUR) {
      this.hits.set(email, recent);
      return false;
    }
    recent.push(now);
    this.hits.delete(email);
    this.hits.set(email, recent);
    pruneOldest(this.hits);
    return true;
  }

  clear(): void {
    this.hits.clear();
  }
}

export const loginThrottle = new LoginThrottle();
export const forgotPasswordLimiter = new ForgotPasswordLimiter();

/**
 * Store compartilhado opcional (Upstash Redis via REST, fetch nativo).
 *
 * Se UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN estiverem definidos,
 * a trava de login e o limite do forgot passam a viver no Redis: sobrevivem
 * a restart e valem para qualquer nº de instâncias. Sem as variáveis, o
 * comportamento é o de memória acima. Qualquer falha do Redis (rede, HTTP,
 * timeout) cai para a memória com log sem PII — anti-abuso nunca derruba o
 * login. As chaves usam SHA-256 do e-mail: nenhum e-mail em claro no Redis.
 */
const REDIS_TIMEOUT_MS = 1500;

const redisConfig = (): { url: string; token: string } | null => {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
};

export const isRedisAntiAbuseEnabled = (): boolean => redisConfig() !== null;

const emailKey = (prefix: string, email: string): string =>
  `fc:${prefix}:${crypto.createHash('sha256').update(email).digest('hex')}`;

/** Executa um comando Redis via REST do Upstash. Lança em qualquer falha. */
const redisCommand = async (command: (string | number)[]): Promise<unknown> => {
  const config = redisConfig();
  if (!config) throw new Error('redis_not_configured');
  const response = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`redis_http_${response.status}`);
  const payload = (await response.json()) as { result?: unknown; error?: string };
  if (payload.error) throw new Error('redis_command_error');
  return payload.result;
};

const logRedisFallback = (op: string): void => {
  if (process.env.NODE_ENV === 'test') return;
  console.warn(JSON.stringify({ level: 'warn', msg: 'antiabuse_redis_fallback', op }));
};

// Scripts Lua: leitura+escrita atômicas, sem corrida entre instâncias.
const LOGIN_FAILURE_SCRIPT = `
local now = tonumber(ARGV[1])
local maxFailures = tonumber(ARGV[2])
local baseLock = tonumber(ARGV[3])
local maxLock = tonumber(ARGV[4])
local ttlMs = tonumber(ARGV[5])
local raw = redis.call('GET', KEYS[1])
local failures, locks, lockedUntil, updatedAt = 0, 0, 0, 0
if raw then
  local ok, state = pcall(cjson.decode, raw)
  if ok and type(state) == 'table' then
    failures = tonumber(state.failures) or 0
    locks = tonumber(state.locks) or 0
    lockedUntil = tonumber(state.lockedUntil) or 0
    updatedAt = tonumber(state.updatedAt) or 0
  end
end
if now - updatedAt > ttlMs then failures, locks, lockedUntil = 0, 0, 0 end
failures = failures + 1
if failures >= maxFailures then
  local lockMs = math.min(baseLock * (2 ^ locks), maxLock)
  lockedUntil = now + lockMs
  locks = locks + 1
  failures = 0
end
local encoded = cjson.encode({failures=failures, locks=locks, lockedUntil=lockedUntil, updatedAt=now})
redis.call('SET', KEYS[1], encoded, 'EX', math.ceil(ttlMs / 1000))
return lockedUntil
`;

const FORGOT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end
return count
`;

/** Segundos restantes de bloqueio de login, ou null se liberado. */
export const loginRetryAfterSeconds = async (email: string): Promise<number | null> => {
  if (!isRedisAntiAbuseEnabled()) return loginThrottle.retryAfterSeconds(email);
  try {
    const raw = await redisCommand(['GET', emailKey('login', email)]);
    if (typeof raw !== 'string' || !raw) return null;
    const state = JSON.parse(raw) as Partial<LoginState>;
    const remaining = (state.lockedUntil ?? 0) - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : null;
  } catch {
    logRedisFallback('login_retry_after');
    return loginThrottle.retryAfterSeconds(email);
  }
};

export const recordLoginFailure = async (email: string): Promise<void> => {
  if (!isRedisAntiAbuseEnabled()) {
    loginThrottle.recordFailure(email);
    return;
  }
  try {
    await redisCommand([
      'EVAL',
      LOGIN_FAILURE_SCRIPT,
      1,
      emailKey('login', email),
      Date.now(),
      LOGIN_MAX_FAILURES,
      LOGIN_BASE_LOCK_MS,
      LOGIN_MAX_LOCK_MS,
      LOGIN_STATE_TTL_MS,
    ]);
  } catch {
    logRedisFallback('login_record_failure');
    loginThrottle.recordFailure(email);
  }
};

export const recordLoginSuccess = async (email: string): Promise<void> => {
  loginThrottle.recordSuccess(email);
  if (!isRedisAntiAbuseEnabled()) return;
  try {
    await redisCommand(['DEL', emailKey('login', email)]);
  } catch {
    logRedisFallback('login_record_success');
  }
};

/**
 * Limite de pedidos de recuperação por e-mail. No Redis é janela fixa de
 * 1 h a partir do primeiro pedido (na memória, deslizante); o teto é o
 * mesmo. Retorna false quando estourou — o chamador mantém a resposta
 * genérica de qualquer forma.
 */
export const tryConsumeForgotPassword = async (email: string): Promise<boolean> => {
  if (!isRedisAntiAbuseEnabled()) return forgotPasswordLimiter.tryConsume(email);
  try {
    const count = await redisCommand([
      'EVAL',
      FORGOT_SCRIPT,
      1,
      emailKey('forgot', email),
      Math.ceil(FORGOT_WINDOW_MS / 1000),
    ]);
    return typeof count === 'number' && count <= FORGOT_MAX_PER_HOUR;
  } catch {
    logRedisFallback('forgot_try_consume');
    return forgotPasswordLimiter.tryConsume(email);
  }
};
