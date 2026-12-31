import dayTrail from '../assets/scenery/day-trail.json';
import yearTrail from '../assets/scenery/year-trail.json';
import type { Mode } from './look';

type Point = [x: number, y: number, depth: number];
const TRAILS: Record<Mode, Point[]> = { day: dayTrail as Point[], year: yearTrail as Point[] };

export interface Spot {
  x: number;
  y: number;
  /** Things further up the mountain are further away, and smaller. */
  scale: number;
  /** Which way the path is heading: 1 right, -1 left. */
  facing: 1 | -1;
}
export function spotAt(mode: Mode, progress: number): Spot {
  const pts = TRAILS[mode];
  const f = Math.max(0, Math.min(1, progress)) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const a = pts[i]!;
  const b = pts[i + 1]!;
  const t = f - i;
  const ahead = pts[Math.min(pts.length - 1, i + 4)]!;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, scale: (pts[0]![2] / (a[2] + (b[2] - a[2]) * t)) ** 0.75, facing: ahead[0] >= a[0] ? 1 : -1 };
}
export const trailPath = (mode: Mode) => `M${TRAILS[mode].map((p) => `${p[0]} ${p[1]}`).join('L')}`;
