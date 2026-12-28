import React, { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * A QR code as a sharp SVG, made at once (no waiting), so it is ready when the bill prints.
 * Black squares on white with a white border, which thermal printers and phone cameras handle well.
 */
export const QrCode: React.FC<{ value: string; sizeMm: number; label: string }> = ({ value, sizeMm, label }) => {
  const qr = useMemo(() => {
    try {
      const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
      let path = '';
      for (let row = 0; row < modules.size; row++) {
        for (let col = 0; col < modules.size; col++) {
          if (modules.get(row, col)) path += `M${col} ${row}h1v1h-1z`;
        }
      }
      return { size: modules.size, path };
    } catch {
      return null; // link too long or not valid: print nothing rather than a broken code
    }
  }, [value]);

  if (!qr) return null;
  const quiet = 2;
  const box = qr.size + quiet * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-quiet} ${-quiet} ${box} ${box}`}
      width={`${sizeMm}mm`}
      height={`${sizeMm}mm`}
      shapeRendering="crispEdges"
      style={{ display: 'block', margin: '0 auto' }}
    >
      <rect x={-quiet} y={-quiet} width={box} height={box} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
};
