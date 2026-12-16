import qrcode from 'qrcode-generator';

/** The squares of a QR code holding `text` (row by row, true = dark), at medium error correction. */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** An SVG path drawing the dark squares, each run in a row as one rectangle, offset by `margin` squares. */
export function qrPath(modules: boolean[][], margin: number): string {
  let d = '';
  modules.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!row[c]) continue;
      let run = 1;
      while (row[c + run]) run++;
      d += `M${c + margin} ${r + margin}h${run}v1h-${run}z`;
      c += run - 1;
    }
  });
  return d;
}
