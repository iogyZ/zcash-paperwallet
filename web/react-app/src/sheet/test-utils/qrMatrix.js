// Two ways of reading a QR drawing back into "row,column" cells, for tests.

// The sheet's own path: one unit square per dark module.
export function cellsOfSheetPath(d) {
  const cells = new Set();
  const squares = d.match(/M\d+ \d+h1v1h-1z/g) || [];
  for (const square of squares) {
    const [, column, row] = /M(\d+) (\d+)/.exec(square);
    cells.add(`${row},${column}`);
  }
  // Nothing but squares in the path.
  if (squares.join('') !== d) throw new Error('the path holds something that is not a unit square');
  return cells;
}

// The SVG the qrcode library renders itself: horizontal strokes, row by row.
// "M x y" starts a row at y = row + 0.5, "h n" draws n modules, "m dx 0"
// skips dx modules.
export function cellsOfLibrarySvg(svg) {
  const d = /stroke="[^"]*" d="([^"]+)"/.exec(svg)[1];
  const cells = new Set();
  let x = 0;
  let row = 0;
  for (const [, command, a, b] of d.matchAll(/([Mmh])(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
    if (command === 'M') {
      x = Number(a);
      row = Number(b) - 0.5;
    } else if (command === 'm') {
      x += Number(a);
    } else {
      for (let i = 0; i < Number(a); i++) cells.add(`${row},${x + i}`);
      x += Number(a);
    }
  }
  return cells;
}

export const transposed = (cells) =>
  new Set([...cells].map((cell) => cell.split(',').reverse().join(',')));
