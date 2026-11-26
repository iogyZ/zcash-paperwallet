import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { cellsOfLibrarySvg, cellsOfSheetPath, transposed } from './test-utils/qrMatrix';
import {
  PANEL_BANDS,
  formatHeight,
  groupAddress,
  panelBands,
  polarPath,
  qrCode,
  rosette,
  splitPhrase,
  waveBand,
} from './geometry';

const REAL_ADDRESS =
  'u1c4hdrd30vk58pxhjjycnexps7jnqk4h0hk6r3kxvrpz8gllsdnlvm63vpaeuvek5ygnjxnq54df7xuxzce4jeq2kx0vx32g8a2f9mu6twkcf4nzey2ps93z75th2z6jm2etd2ynaky2kjmj60hstk094ufptx6efgpqfy4y9n0e2c5kfgezxh6akn5cd558800xy080u0jy6vvvw9yp';

const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

test('a polar path is closed and stays at the radius asked for', () => {
  const d = polarPath(() => 10, 360);
  expect(d.startsWith('M10.000 0.000')).toBe(true);
  expect(d.endsWith('Z')).toBe(true);
  const values = numbers(d);
  for (let i = 0; i < values.length; i += 2) {
    expect(Math.hypot(values[i], values[i + 1])).toBeCloseTo(10, 2);
  }
});

test('the rosette fits its box and has 24 lobes and 24 dots', () => {
  const { viewBox, paths, dots } = rosette();
  expect(viewBox).toBe('-31 -31 62 62');
  expect(dots).toHaveLength(24);
  for (const { d } of paths) {
    for (const value of numbers(d)) expect(Math.abs(value)).toBeLessThanOrEqual(31);
  }
  // The outer line swings 24 times between 28.85 and 30.55.
  const outer = numbers(paths[0].d);
  const radii = [];
  for (let i = 0; i < outer.length; i += 2) radii.push(Math.hypot(outer[i], outer[i + 1]));
  expect(Math.max(...radii)).toBeCloseTo(30.55, 1);
  expect(Math.min(...radii)).toBeCloseTo(28.85, 1);
  // One lobe each time the line crosses its mean radius going outward.
  let lobes = 0;
  for (let i = 1; i < radii.length; i++) if (radii[i - 1] < 29.7 && radii[i] >= 29.7) lobes++;
  expect(lobes).toBe(24);
  // Exactly one path is the core, under the Zcash mark.
  expect(paths.filter((p) => p.core)).toHaveLength(1);
});

test('the rosette is computed once', () => {
  expect(rosette()).toBe(rosette());
});

test('a wave band stays within its amplitude and its width', () => {
  const paths = waveBand(8, 202, 50, 1.1, 5.2, 6);
  expect(paths).toHaveLength(6);
  for (const d of paths) {
    const values = numbers(d);
    for (let i = 0; i < values.length; i += 2) {
      expect(values[i]).toBeGreaterThanOrEqual(8);
      expect(values[i]).toBeLessThanOrEqual(202);
      expect(Math.abs(values[i + 1] - 50)).toBeLessThanOrEqual(1.1001);
    }
  }
  // The layers are different curves, or they would print as one line.
  expect(new Set(paths).size).toBe(6);
});

test('no decoration comes closer than 7 mm to the edge of the sheet', () => {
  // Home printers cannot print there.
  for (const panel of Object.keys(PANEL_BANDS)) {
    for (const band of panelBands(panel)) {
      for (const d of band.paths) {
        const values = numbers(d);
        for (let i = 0; i < values.length; i += 2) {
          expect(values[i]).toBeGreaterThanOrEqual(7);
          expect(values[i]).toBeLessThanOrEqual(203);
        }
      }
    }
  }
  // Panel A is the top of the sheet and panel C the bottom.
  expect(Math.min(...PANEL_BANDS.a.map((b) => b.y - b.amplitude))).toBeGreaterThanOrEqual(6);
  expect(Math.max(...PANEL_BANDS.c.map((b) => b.y + b.amplitude))).toBeLessThanOrEqual(92);
});

// No QR reader runs here, so the drawing is compared, module by module, with
// the SVG the qrcode library renders on its own for the same data. A phone
// reading the printed sheet is still part of the manual check.
test('the QR drawn is, module by module, the one the library renders itself', async () => {
  for (const [data, level] of [
    [REAL_ADDRESS, 'M'],
    ['uview1' + 'q'.repeat(504), 'L'],
    ['short', 'M'],
  ]) {
    const { size, d } = qrCode(data, level);
    const own = cellsOfSheetPath(d);
    const svg = await QRCode.toString(data, { type: 'svg', margin: 0, errorCorrectionLevel: level });
    const reference = cellsOfLibrarySvg(svg);

    expect(svg).toContain(`viewBox="0 0 ${size} ${size}"`);
    expect(own.size).toBeGreaterThan(100);
    expect([...own].sort()).toEqual([...reference].sort());
    // Rows and columns are not swapped: a real code is not its own mirror.
    expect([...transposed(own)].sort()).not.toEqual([...reference].sort());
  }
});

test('different data and different correction levels give different codes', () => {
  expect(qrCode(REAL_ADDRESS, 'M').d).not.toBe(qrCode(REAL_ADDRESS.replace(/p$/, 'q'), 'M').d);
  expect(qrCode(REAL_ADDRESS, 'L').size).toBeLessThanOrEqual(qrCode(REAL_ADDRESS, 'M').size);
});

test('the QR of a real address and of a real size viewing key stay printable', () => {
  // 38 mm wide with a quiet zone of 2 modules each side: a module must
  // stay near half a millimetre to survive a home printer.
  const address = qrCode(REAL_ADDRESS, 'M');
  expect(38 / (address.size + 4)).toBeGreaterThan(0.5);
  const viewingKey = qrCode('uview1' + 'q'.repeat(504), 'L');
  expect(viewingKey.size).toBeLessThanOrEqual(81);
  expect(38 / (viewingKey.size + 4)).toBeGreaterThan(0.44);
});

test('an address is cut in groups of eight, losing nothing', () => {
  const groups = groupAddress(REAL_ADDRESS);
  expect(groups.join('')).toBe(REAL_ADDRESS);
  expect(groups).toHaveLength(27);
  expect(groups.slice(0, -1).every((g) => g.length === 8)).toBe(true);
  expect(groupAddress('')).toEqual([]);
  expect(groupAddress(undefined)).toEqual([]);
});

test('a block height is spaced in thousands, with the same digits', () => {
  expect(formatHeight(3607782)).toBe('3 607 782');
  expect(formatHeight(3607782).replace(/ /g, '')).toBe('3607782');
  expect(formatHeight(999)).toBe('999');
  expect(formatHeight(1000)).toBe('1 000');
  expect(formatHeight('3572000')).toBe('3 572 000');
  expect(formatHeight(undefined)).toBe('0');
});

test('a phrase is split into its words, whatever the spacing', () => {
  expect(splitPhrase('abandon  ability\nable ')).toEqual(['abandon', 'ability', 'able']);
  expect(splitPhrase('')).toEqual([]);
  expect(splitPhrase(undefined)).toEqual([]);
});

test('the drawing code never touches the recovery phrase or the network', () => {
  const source = fs.readFileSync(path.join(__dirname, 'geometry.js'), 'utf8');
  expect(source).not.toMatch(/fetch\(|XMLHttpRequest|localStorage|sessionStorage|console\./);
  expect(source).not.toMatch(/\.seed\b/);
});
