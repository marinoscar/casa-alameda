// The colors of the brand (brand/README.md) and the painted wheel in Braille dots.
import { createElement } from 'react';

export const h = createElement;
const plain = 'NO_COLOR' in process.env && process.env.NO_COLOR !== '';
const color = (hex) => (plain ? undefined : hex);
export const C = { red: color('#ff5a36'), teal: color('#2fc4b2'), sun: color('#ffc83d'), milk: color('#fff1d6'), soft: color('#a9c4bf'), field: color('#0f3d44'), line: color('#24525a') };

/** One petal of brand/mark-small.svg, pointing up, in a circle of radius 100. */
export const PETAL = 'M0 -30 C 27 -46, 26 -78, 0 -94 C -26 -78, -27 -46, 0 -30Z';
const HUB = 17;
function outline() {
  const n = PETAL.match(/-?\d+/g).map(Number);
  const points = [];
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of [n.slice(0, 8), n.slice(6, 14)]) {
    for (let i = 0; i < 16; i += 1) { const t = i / 16; const b = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; points.push([(b[0] * x0 + b[1] * x1 + b[2] * x2 + b[3] * x3) * 0.9, b[0] * y0 + b[1] * y1 + b[2] * y2 + b[3] * y3]); }
  }
  return points;
}
const inside = (points, x, y) => { let yes = false; for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) { const [a, b] = points[i]; const [c, d] = points[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes; } return yes; };
/** Lines of { text, color }: a character holds 2 x 4 dots and has one color. */
export function wheel(columns) {
  const points = outline();
  const size = columns * 2;
  const of = (x, y) => {
    if (Math.hypot(x, y) < HUB) return 3;
    for (let k = 0; k < 9; k += 1) { const a = (-k * 40 * Math.PI) / 180; if (inside(points, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a))) return k % 3; }
    return -1;
  };
  const colors = [C.red, C.teal, C.sun, C.milk];
  const lines = [];
  for (let row = 0; row < size / 4; row += 1) {
    const line = [];
    for (let column = 0; column < columns; column += 1) {
      let bits = 0;
      const votes = [0, 0, 0, 0];
      for (const [dx, dy, bit] of [[0, 0, 1], [0, 1, 2], [0, 2, 4], [1, 0, 8], [1, 1, 16], [1, 2, 32], [0, 3, 64], [1, 3, 128]]) {
        const k = of(((column * 2 + dx + 0.5) / size) * 192 - 96, ((row * 4 + dy + 0.5) / size) * 192 - 96);
        if (k >= 0) { bits += bit; votes[k] += 1; }
      }
      const c = bits ? colors[votes.indexOf(Math.max(...votes))] : undefined;
      const text = bits ? String.fromCharCode(0x2800 + bits) : ' ';
      if (line.length && line.at(-1).color === c) line.at(-1).text += text; else line.push({ text, color: c });
    }
    lines.push(line);
  }
  return lines;
}
