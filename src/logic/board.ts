/** The geometry of the vision board, in board units: the board is always this wide, whatever the screen. */
export const BOARD = 1200;
export const MARGIN = 34;

export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}
const LIMIT = { w: [90, 1130], h: [60, 1130], tilt: 25 } as const;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const round = (n: number) => Math.round(n * 10) / 10;

export const moved = (p: Place, dx: number, dy: number): Place => ({ ...p, x: round(clamp(p.x + dx, 4, BOARD - p.w - 4)), y: round(Math.max(4, p.y + dy)) });

/** Grows a card from its lower right corner. The opposite corner stays pinned, even when the card hangs at an angle. */
export function resized(p: Place, dx: number, dy: number, keepShape = false): Place {
  const a = (p.tilt * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  let w = clamp(p.w + dx * cos + dy * sin, LIMIT.w[0], LIMIT.w[1]);
  let h = clamp(p.h - dx * sin + dy * cos, LIMIT.h[0], LIMIT.h[1]);
  if (keepShape) {
    const by = clamp(Math.max(w / p.w, h / p.h), Math.max(LIMIT.w[0] / p.w, LIMIT.h[0] / p.h), Math.min(LIMIT.w[1] / p.w, LIMIT.h[1] / p.h));
    w = p.w * by;
    h = p.h * by;
  }
  const gx = (w - p.w) / 2;
  const gy = (h - p.h) / 2;
  const cx = p.x + p.w / 2 + gx * cos - gy * sin;
  const cy = p.y + p.h / 2 + gx * sin + gy * cos;
  return { ...p, w: round(w), h: round(h), x: round(cx - w / 2), y: round(cy - h / 2) };
}

/** Turns a card, settling on straight when it is nearly there. */
export function turned(p: Place, degrees: number): Place {
  const t = clamp(degrees, -LIMIT.tilt, LIMIT.tilt);
  return { ...p, tilt: Math.abs(t) < 1.6 ? 0 : round(t) };
}

/** Half the height a card takes up once it is turned. */
export const halfHeight = (p: Place) => {
  const a = (Math.abs(p.tilt) * Math.PI) / 180;
  return (p.w * Math.sin(a) + p.h * Math.cos(a)) / 2;
};

const STEP = 10;
/** The outline of what already hangs on the board, so something new goes to the highest place with room for it. */
function outline(gap: number) {
  const tops = Array.from({ length: BOARD / STEP }, () => MARGIN);
  return {
    put(w: number, h: number): { x: number; y: number } {
      const span = Math.ceil(w / STEP);
      let best = { x: MARGIN, y: Infinity };
      for (let i = Math.ceil(MARGIN / STEP); i + span <= tops.length - Math.floor(MARGIN / STEP) || i === Math.ceil(MARGIN / STEP); i++) {
        const y = Math.max(...tops.slice(i, i + span));
        if (y < best.y - 1) best = { x: i * STEP, y };
      }
      this.fill(best.x, best.y, w, h);
      return best;
    },
    fill(x: number, y: number, w: number, h: number) {
      for (let i = Math.max(0, Math.floor((x - gap) / STEP)); i < Math.min(tops.length, Math.ceil((x + w + gap) / STEP)); i++) tops[i] = Math.max(tops[i]!, y + h + gap);
    },
  };
}
export function freeSpot(placed: readonly Place[], w: number, h: number): { x: number; y: number } {
  const line = outline(26);
  for (const p of placed) line.fill(p.x, p.y, p.w, p.h);
  return line.put(w, h);
}
/** Hangs everything in even rows, keeping each card's size, angle and rough order. */
export function tidied<T extends Place>(cards: readonly T[]): T[] {
  const line = outline(26);
  return [...cards].sort((a, b) => a.y + a.x / 4 - (b.y + b.x / 4)).map((c) => ({ ...c, ...line.put(c.w, c.h) }));
}
