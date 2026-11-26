// The drawings of the printed sheet, as numbers and path strings.
//
// Security printing: a rosette, bands of interlaced waves, a grid for the
// words. Everything here is computed from fixed formulas and from public
// data (the address, a block height). Nothing in this file receives the
// recovery phrase.
import QRCode from "qrcode";

const TAU = Math.PI * 2;

// A closed curve r = fn(angle) around the origin, as an SVG path.
export function polarPath(fn, steps = 720) {
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * TAU;
    const r = fn(angle);
    d += (i ? "L" : "M") + (Math.cos(angle) * r).toFixed(3) + " " + (Math.sin(angle) * r).toFixed(3);
  }
  return d + "Z";
}

const family = (count, fn) =>
  Array.from({ length: count }, (_, k) => polarPath(fn((k * TAU) / count))).join(" ");

let rosetteCache = null;

// The seal: a rosette of 24 lobes, three rings and a ring of 24 dots, in a
// 62 by 62 box centred on the origin. `core` marks what sits under the
// Zcash mark, for the screen version that opens a window there.
export function rosette() {
  if (rosetteCache) return rosetteCache;
  const paths = [
    { d: polarPath((a) => 29.7 + 0.85 * Math.cos(24 * a)), width: 0.9 },
    {
      d:
        family(10, (phase) => (a) => 24.6 + 3.3 * Math.sin(24 * a + phase)) +
        " " +
        family(6, (phase) => (a) => 24.6 + 1.6 * Math.sin(48 * a + phase)),
      width: 0.3,
    },
    { d: polarPath(() => 20.2), width: 0.75 },
    { d: family(8, (phase) => (a) => 16.1 + 2.7 * Math.sin(-12 * a + phase)), width: 0.3 },
    { d: polarPath(() => 12.4), width: 0.75 },
    { d: polarPath(() => 10.3), width: 1.5, core: true },
  ];
  const dots = Array.from({ length: 24 }, (_, i) => {
    const angle = (TAU * i) / 24 - Math.PI / 2;
    return { cx: (8.4 * Math.cos(angle)).toFixed(2), cy: (8.4 * Math.sin(angle)).toFixed(2), r: 0.42 };
  });
  rosetteCache = { viewBox: "-31 -31 62 62", paths, dots };
  return rosetteCache;
}

// A band of `layers` waves that cross each other, from x0 to x1 around y.
export function waveBand(x0, x1, y, amplitude, wavelength, layers) {
  const paths = [];
  for (let j = 0; j < layers; j++) {
    const phase = (j / layers) * TAU;
    let d = "";
    for (let x = x0, i = 0; x <= x1 + 0.01; x += 0.5, i++) {
      const yy =
        y + amplitude * Math.sin((TAU * x) / wavelength + phase) * Math.cos((Math.PI * x) / (wavelength * 7));
      d += (i ? "L" : "M") + x.toFixed(2) + " " + yy.toFixed(3);
    }
    paths.push(d);
  }
  return paths;
}

// The bands of each panel, in the panel's 210 by 99 millimetre box.
export const PANEL_BANDS = {
  a: [
    { y: 7.2, amplitude: 1.1, wavelength: 5.2, layers: 6, width: 0.1, opacity: 0.8 },
    { y: 95.2, amplitude: 1.1, wavelength: 5.2, layers: 6, width: 0.1, opacity: 0.8 },
  ],
  b: [
    { y: 5.4, amplitude: 0.8, wavelength: 4, layers: 5, width: 0.09, opacity: 0.6 },
    { y: 94.4, amplitude: 0.8, wavelength: 4, layers: 5, width: 0.09, opacity: 0.6 },
  ],
  c: [{ y: 90.6, amplitude: 1.1, wavelength: 5.2, layers: 6, width: 0.1, opacity: 0.8 }],
};

const bandCache = {};

export function panelBands(panel) {
  if (!bandCache[panel]) {
    bandCache[panel] = PANEL_BANDS[panel].map((band) => ({
      ...band,
      paths: waveBand(8, 202, band.y, band.amplitude, band.wavelength, band.layers),
    }));
  }
  return bandCache[panel];
}

// A QR code as one SVG path of unit squares, with its size in modules.
// `level` is the error correction: "M" for the address, "L" for the long
// viewing key, where bigger modules matter more than redundancy.
export function qrCode(data, level = "M") {
  const { modules } = QRCode.create(String(data), { errorCorrectionLevel: level });
  const { size } = modules;
  let d = "";
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (modules.get(row, column)) d += `M${column} ${row}h1v1h-1z`;
    }
  }
  return { size, d };
}

// "u1abcdefgh..." in groups a person can follow with a finger.
export function groupAddress(address, groupSize = 8) {
  const text = String(address || "");
  const groups = [];
  for (let i = 0; i < text.length; i += groupSize) groups.push(text.slice(i, i + groupSize));
  return groups;
}

// 3572000 as "3 572 000": the same digits in every language, spaced so
// that copying it by hand goes right.
export function formatHeight(height) {
  const digits = String(Math.trunc(Number(height) || 0));
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// The 24 words, or fewer if the phrase is not what it should be: the sheet
// then shows the gap instead of hiding it.
export function splitPhrase(phrase) {
  return String(phrase || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}
