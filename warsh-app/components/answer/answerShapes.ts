// Shapes drawn in Figma for the answer animations.

/** Reed-pen tick inside the seal (12.5 × 10.45). */
export const TICK_WIDTH = 12.5;
export const TICK_HEIGHT = 10.45;
export const TICK_PATH =
  "M0 5.71 1.16 7.39 2.29 9.09 2.75 9.79 2.95 10.02 3.23 10.24 3.58 10.4 3.98 10.45 4.37 10.37 4.69 10.2 4.96 10 " +
  "5.81 9.11 6.85 8.01 7.86 6.88 8.83 5.71 9.74 4.51 10.61 3.28 11.44 2.02 12.5 .32 12.04 0 11.11 1.17 10.16 2.32 " +
  "9.2 3.43 8.2 4.51 7.17 5.55 6.1 6.55 4.99 7.53 3.86 8.52 2.9 7.54 1.75 6.38 .63 5.19Z";

export const PEN_LINE_HEIGHT = 12;

/** The pen line under a word: thin where the pen lands and lifts, thicker between. */
export function penLinePath(width: number): string {
  const steps = 40;
  // A short word gets a flatter, finer line, so it never looks like a smile.
  const bow = Math.min(2.4, width * 0.018);
  const swell = Math.min(2.5, 0.9 + width * 0.013);
  const upper: string[] = [];
  const lower: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = (width - u * width).toFixed(2);
    const y = 4 + bow * Math.sin(Math.PI * u) + 0.7 * u;
    const half = (0.9 + swell * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.86)) ** 0.8) / 2;
    upper.push(`${x} ${(y - half).toFixed(2)}`);
    lower.unshift(`${x} ${(y + half).toFixed(2)}`);
  }
  return `M${upper.concat(lower).join(" ")}Z`;
}

export type Box = { x: number; y: number; width: number; height: number };

const SEAL_INSET_X = 6;
const SEAL_INSET_Y = 4;
const ARC_RISE = 40;
const SIDE_BULGE = 20;

/**
 * The curve from the tapped answer to the right one. It is drawn behind the
 * answer cards, so it can never cross their text.
 */
export function answerPath(from: Box, to: Box): { d: string; length: number } {
  const end = { x: to.x + to.width - SEAL_INSET_X, y: to.y + SEAL_INSET_Y };
  const sameRow = Math.abs(from.y - to.y) < Math.min(from.height, to.height) / 2;
  const sameColumn = Math.abs(from.x - to.x) < Math.min(from.width, to.width) / 2;
  const above = to.y < from.y;

  let start = { x: from.x + from.width / 2, y: above || sameRow ? from.y : from.y + from.height };
  let control: { x: number; y: number };
  if (sameRow) {
    control = { x: (start.x + end.x) / 2, y: Math.max(4, Math.min(from.y, to.y) - ARC_RISE) };
  } else if (sameColumn) {
    start = { x: from.x + from.width - 16, y: start.y };
    control = { x: from.x + from.width + SIDE_BULGE, y: (start.y + end.y) / 2 };
  } else {
    control = { x: end.x + SEAL_INSET_X, y: start.y };
  }

  let length = 0;
  let previous = start;
  for (let i = 1; i <= 24; i++) {
    const u = i / 24;
    const at = (a: number, b: number, c: number) => (1 - u) ** 2 * a + 2 * u * (1 - u) * b + u ** 2 * c;
    const point = { x: at(start.x, control.x, end.x), y: at(start.y, control.y, end.y) };
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  return { d: `M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`, length };
}
