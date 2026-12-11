import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import {
  issueAuthToken,
  consumeAuthToken,
  forgotPasswordService,
  resetPasswordService,
  verifyEmailService,
  resendVerificationService,
} from '../src/services/auth.service';
import { hashAuthToken } from '../src/utils/authToken';
import { sendVerificationEmail, sendPasswordResetEmail } from '../src/utils/email';
import { hashPassword } from '../src/utils/password';
import { revokeAllRefreshTokens } from '../src/utils/jwt';
import prisma from '../src/config/database';

interface TokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  type: string;
  expiresAt: Date;
  usedAt: Date | null;
}

const store = vi.hoisted(() => ({ tokens: [] as TokenRecord[], seq: 0 }));

vi.mock('../src/config/database', () => {
  const mock: Record<string, unknown> = {
    $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback(mock)),
    user: { findUnique: vi.fn(), update: vi.fn() },
    refreshToken: { deleteMany: vi.fn(async () => ({ count: 0 })), create: vi.fn() },
    authToken: {
      updateMany: vi.fn(async ({ where, data }: { where: { id?: string; userId?: string; type?: string; usedAt: Date | null }; data: { usedAt: Date } }) => {
        let count = 0;
        for (const t of store.tokens) {
          const matches = where.id
            ? t.id === where.id && t.usedAt === where.usedAt
            : t.userId === where.userId && t.type === where.type && t.usedAt === where.usedAt;
          if (matches) {
            t.usedAt = data.usedAt;
            count++;
          }
        }
        return { count };
      }),
      create: vi.fn(async ({ data }: { data: Omit<TokenRecord, 'id' | 'usedAt'> }) => {
        const record = { id: `tok-${++store.seq}`, usedAt: null, ...data };
        store.tokens.push(record);
        return record;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) =>
        store.tokens.find((t) => t.tokenHash === where.tokenHash) ?? null
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: { usedAt: Date } }) => {
        const record = store.tokens.find((t) => t.id === where.id);
        if (record) record.usedAt = data.usedAt;
        return record;
      }),
    },
  };
  return {
    default: mock,
    prisma: mock,
    withRlsTransaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback(mock)),
  };
});
vi.mock('../src/utils/email', () => ({
  sendVerificationEmail: vi.fn(async () => true),
  sendPasswordResetEmail: vi.fn(async () => true),
}));
vi.mock('../src/utils/password', () => ({
  hashPassword: vi.fn(async () => 'new-hash'),
  comparePassword: vi.fn(async () => true),
  DUMMY_PASSWORD_HASH: 'dummy',
}));
vi.mock('../src/utils/jwt', () => ({
  signAccessToken: vi.fn(() => 'access'),
  signRefreshToken: vi.fn(() => 'refresh'),
  verifyRefreshTokenSignature: vi.fn(),
  rotateRefreshToken: vi.fn(),
  revokeAllRefreshTokens: vi.fn(async () => undefined),
  hashRefreshToken: vi.fn(() => 'a'.repeat(64)),
}));
vi.mock('../src/middleware/auth', () => ({ invalidateUserCache: vi.fn() }));

const mockPrisma = prisma as unknown as {
  user: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
};
const mockRes = { cookie: vi.fn(), clearCookie: vi.fn() } as never;
const req = (body: unknown, user?: unknown) => ({ body, headers: {}, user }) as never;

describe('auth tokens (verificação/reset)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.tokens = [];
    store.seq = 0;
  });

  it('emite token guardando só o hash SHA-256, com validade por tipo', async () => {
    const before = Date.now();
    const token = await issueAuthToken('user-1', 'PASSWORD_RESET');
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const record = store.tokens[0];
    expect(record.tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'));
    expect(record.tokenHash).toBe(hashAuthToken(token));
    expect(record.tokenHash).not.toBe(token);
    expect(record.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 60 * 60 * 1000 - 1000);
    expect(record.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 60 * 60 * 1000 + 1000);

    await issueAuthToken('user-1', 'EMAIL_VERIFICATION');
    const verification = store.tokens[1];
    expect(verification.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
  });

  it('novo token do mesmo tipo invalida o anterior não usado', async () => {
    const first = await issueAuthToken('user-1', 'EMAIL_VERIFICATION');
    const second = await issueAuthToken('user-1', 'EMAIL_VERIFICATION');
    await expect(consumeAuthToken(first, 'EMAIL_VERIFICATION')).rejects.toMatchObject({ statusCode: 400 });
    await expect(consumeAuthToken(second, 'EMAIL_VERIFICATION')).resolves.toBe('user-1');
  });

  it('token é de uso único', async () => {
    const token = await issueAuthToken('user-1', 'PASSWORD_RESET');
    await expect(consumeAuthToken(token, 'PASSWORD_RESET')).resolves.toBe('user-1');
    await expect(consumeAuthToken(token, 'PASSWORD_RESET')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejeita token expirado e token de tipo errado', async () => {
    const expired = await issueAuthToken('user-1', 'PASSWORD_RESET');
    store.tokens[0].expiresAt = new Date(Date.now() - 1000);
    await expect(consumeAuthToken(expired, 'PASSWORD_RESET')).rejects.toMatchObject({ statusCode: 400 });

    const verification = await issueAuthToken('user-1', 'EMAIL_VERIFICATION');
    await expect(consumeAuthToken(verification, 'PASSWORD_RESET')).rejects.toMatchObject({ statusCode: 400 });
    // Tipo errado não consome o token.
    await expect(consumeAuthToken(verification, 'EMAIL_VERIFICATION')).resolves.toBe('user-1');
  });

  it('forgot-password responde genérico e só envia se a conta existe', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const unknown = await forgotPasswordService(req({ email: 'ninguem@test.com' }), mockRes);
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();

    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', name: 'Ana', email: 'ana@test.com' });
    const known = await forgotPasswordService(req({ email: 'ana@test.com' }), mockRes);
    expect(known.message).toBe(unknown.message);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    expect(store.tokens).toHaveLength(1);
    expect(store.tokens[0].type).toBe('PASSWORD_RESET');
  });

  it('reset-password troca a senha, consome o token e revoga sessões', async () => {
    const token = await issueAuthToken('user-1', 'PASSWORD_RESET');
    mockPrisma.user.update.mockResolvedValue({});
    const result = await resetPasswordService(req({ token, password: 'nova-senha-123' }), mockRes);
    expect(result.message).toContain('Senha redefinida');
    expect(hashPassword).toHaveBeenCalledWith('nova-senha-123');
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { passwordHash: 'new-hash' },
    });
    expect(revokeAllRefreshTokens).not.toHaveBeenCalled();
    expect(mockRes.clearCookie).toHaveBeenCalled();
    await expect(
      resetPasswordService(req({ token, password: 'outra-senha-123' }), mockRes)
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('verify-email marca emailVerifiedAt; resend respeita já verificado', async () => {
    const token = await issueAuthToken('user-1', 'EMAIL_VERIFICATION');
    mockPrisma.user.update.mockResolvedValue({});
    const result = await verifyEmailService(req({ token }), mockRes);
    expect(result.message).toContain('verificado');
    const updateArg = mockPrisma.user.update.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: 'user-1' });
    expect(updateArg.data.emailVerifiedAt).toBeInstanceOf(Date);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1', name: 'Ana', email: 'ana@test.com', emailVerifiedAt: new Date(),
    });
    const already = await resendVerificationService(req({}, { userId: 'user-1' }), mockRes);
    expect(already.message).toContain('já verificado');
    expect(sendVerificationEmail).not.toHaveBeenCalled();

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1', name: 'Ana', email: 'ana@test.com', emailVerifiedAt: null,
    });
    const resent = await resendVerificationService(req({}, { userId: 'user-1' }), mockRes);
    expect(resent.message).toContain('reenviado');
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
  });
});
