/**
 * Anti-abuso por conta, em memória (processo único).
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
