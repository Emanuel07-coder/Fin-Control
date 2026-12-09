import { describe, it, expect } from 'vitest';
import { addMonthsClamped, occurrenceDate } from '../src/utils/recurrence';
import { sanitizeCsvCell } from '../src/controllers/user.controller';
import { hashRefreshToken } from '../src/utils/jwt';
import { csrfProtection } from '../src/middleware/csrf';

describe('recorrência mensal com clamp', () => {
  it('31/jan + 1 mês = 28/fev (não março)', () => {
    const result = addMonthsClamped(new Date(2026, 0, 31), 1);
    expect(result.getMonth()).toBe(1);
    expect(result.getDate()).toBe(28);
  });
  it('ocorrências mensais mantêm o dia quando possível', () => {
    expect(occurrenceDate(new Date(2026, 0, 15), 'MONTHLY', 2).getMonth()).toBe(2);
  });
});

describe('CSV injection', () => {
  it('neutraliza fórmulas', () => {
    expect(sanitizeCsvCell('=2+2')).toContain("'=2+2");
    expect(sanitizeCsvCell('@SUM(A1)')).toContain("'@SUM");
    expect(sanitizeCsvCell('normal')).toBe('"normal"');
  });
});

describe('hash de refresh token', () => {
  it('é SHA-256 hex e diferente do token', () => {
    const hash = hashRefreshToken('token-secreto');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain('token-secreto');
  });
});

describe('CSRF', () => {
  const run = (req: any) => new Promise<any>((resolve) => csrfProtection(req, {} as any, resolve));
  it('bloqueia escrita com cookie e sem header CSRF', async () => {
    const err = await run({ method: 'POST', path: '/api/transactions', headers: { cookie: 'refreshToken=x; csrfToken=abc' } });
    expect(err?.statusCode).toBe(403);
  });
  it('aceita header igual ao cookie', async () => {
    const err = await run({ method: 'POST', path: '/api/transactions', headers: { cookie: 'refreshToken=x; csrfToken=abc', 'x-csrf-token': 'abc' } });
    expect(err).toBeUndefined();
  });
  it('não bloqueia requisição só Bearer, sem cookies', async () => {
    const err = await run({ method: 'POST', path: '/api/transactions', headers: {} });
    expect(err).toBeUndefined();
  });
});
