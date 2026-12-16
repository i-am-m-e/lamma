import { describe, expect, test } from 'vitest';
import { qrModules, qrPath } from './qr';

const URL = 'otpauth://totp/Lamma:dina_k?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=Lamma';

describe('the QR code for the authenticator app', () => {
  test('is a square grid of a real QR size', () => {
    const m = qrModules(URL);
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect((n - 17) % 4).toBe(0);
    expect(m.every((row) => row.length === n)).toBe(true);
  });

  test('has the three corner squares a camera looks for', () => {
    const m = qrModules(URL);
    const n = m.length;
    for (const [top, left] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
          expect(m[top + r][left + c]).toBe(ring !== 2);
        }
      }
    }
  });

  test('changes with the text it holds', () => {
    expect(qrModules(URL)).not.toEqual(qrModules(URL.replace('dina_k', 'karim')));
  });

  test('draws each run of dark squares in a row as one rectangle, inside the margin', () => {
    const grid = [
      [true, true, false, true],
      [false, false, false, false],
      [true, false, false, false],
    ];
    expect(qrPath(grid, 4)).toBe('M4 4h2v1h-2zM7 4h1v1h-1zM4 6h1v1h-1z');
  });
});
