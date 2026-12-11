import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MfaQrCode } from './MfaQrCode';

const URI =
  'otpauth://totp/FinControl:ana%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=FinControl&algorithm=SHA1&digits=6&period=30';

describe('MfaQrCode', () => {
  it('renderiza SVG com módulos do QR e rótulo acessível', () => {
    const { container } = render(<MfaQrCode value={URI} />);
    const svg = screen.getByRole('img', { name: /QR code/i });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    const path = container.querySelector('path');
    expect(path).not.toBeNull();
    // Matriz real: centenas de módulos escuros desenhados.
    expect((path?.getAttribute('d') ?? '').length).toBeGreaterThan(1000);
    // O segredo não aparece como texto no DOM do QR.
    expect(container.textContent).not.toContain('JBSWY3DPEHPK3PXP');
  });

  it('valor inválido/vazio não quebra a tela (retorna null)', () => {
    const { container } = render(<MfaQrCode value="" />);
    expect(container.querySelector('svg')).toBeNull();
  });
});
