import { describe, it, expect } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { getApiErrorMessage, getBlobApiErrorMessage, isMfaRequiredError } from './apiError';

const axiosErrorWith = (status: number, data: unknown): AxiosError => {
  const err = new AxiosError('request failed');
  err.response = {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  };
  return err;
};

describe('getApiErrorMessage', () => {
  it('exibe a mensagem do backend (ex.: 403 de e-mail não verificado)', () => {
    const err = axiosErrorWith(403, { error: 'Verifique seu e-mail para continuar.' });
    expect(getApiErrorMessage(err, 'fallback')).toBe('Verifique seu e-mail para continuar.');
  });

  it('usa o fallback sem corpo de erro', () => {
    expect(getApiErrorMessage(new Error('x'), 'fallback')).toBe('fallback');
    expect(getApiErrorMessage(axiosErrorWith(500, {}), 'fallback')).toBe('fallback');
  });
});

describe('getBlobApiErrorMessage', () => {
  it('lê o JSON de erro dentro do blob da exportação', async () => {
    const blob = new Blob([JSON.stringify({ error: 'Senha incorreta.' })], {
      type: 'application/json',
    });
    const err = axiosErrorWith(401, blob);
    await expect(getBlobApiErrorMessage(err, 'fallback')).resolves.toBe('Senha incorreta.');
  });
});

describe('isMfaRequiredError', () => {
  it('detecta 401 com code MFA_REQUIRED', () => {
    expect(isMfaRequiredError(axiosErrorWith(401, { code: 'MFA_REQUIRED' }))).toBe(true);
  });

  it('detecta 401 com erro citando MFA', () => {
    expect(isMfaRequiredError(axiosErrorWith(401, { error: 'MFA obrigatório' }))).toBe(true);
  });

  it('não confunde credencial inválida com MFA', () => {
    expect(isMfaRequiredError(axiosErrorWith(401, { error: 'Credenciais inválidas' }))).toBe(false);
    expect(isMfaRequiredError(axiosErrorWith(403, { code: 'MFA_REQUIRED' }))).toBe(false);
  });
});
