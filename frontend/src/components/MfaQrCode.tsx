import React, { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * QR code do otpauthUri gerado 100% no navegador, como SVG inline a partir
 * da matriz de módulos da lib `qrcode` (sem canvas e sem imagem externa,
 * então funciona com a CSP atual: img-src 'self' data:).
 * O segredo TOTP nunca sai do aparelho nesta etapa.
 */
export const MfaQrCode: React.FC<{ value: string; size?: number }> = ({ value, size = 208 }) => {
  const path = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const { modules } = qr;
      const quiet = 2; // margem (quiet zone) em módulos
      const dim = modules.size + quiet * 2;
      let d = '';
      for (let y = 0; y < modules.size; y += 1) {
        for (let x = 0; x < modules.size; x += 1) {
          if (modules.data[y * modules.size + x]) {
            d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
          }
        }
      }
      return { d, dim };
    } catch {
      return null;
    }
  }, [value]);

  if (!path) return null;

  return (
    <svg
      role="img"
      aria-label="QR code para configurar a autenticação em dois fatores no aplicativo autenticador"
      viewBox={`0 0 ${path.dim} ${path.dim}`}
      width={size}
      height={size}
      className="rounded-lg bg-white p-2"
      shapeRendering="crispEdges"
    >
      <rect width={path.dim} height={path.dim} fill="#ffffff" />
      <path d={path.d} fill="#111111" />
    </svg>
  );
};
