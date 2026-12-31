/** Where the moon really is in its cycle on a given day: 0 new, 0.5 full. Good to about half a day. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MONTH = 29.530588853 * 86_400_000;
export const moonPhase = (at: Date): number => ((((at.getTime() - NEW_MOON) % MONTH) + MONTH) % MONTH) / MONTH;

/** The lit part of the disc as an SVG path. */
export function moonPath(phase: number, r: number): string {
  const waning = phase > 0.5;
  const p = waning ? 1 - phase : phase;
  const rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
  const gibbous = p > 0.25;
  // outer limb down the lit side, then back up along the shadow's edge
  const outer = waning ? 0 : 1;
  const inner = waning ? (gibbous ? 0 : 1) : gibbous ? 1 : 0;
  return `M0 ${-r}A${r} ${r} 0 0 ${outer} 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${inner} 0 ${-r}Z`;
}
export function moonName(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return 'New moon';
  if (phase < 0.22) return 'Waxing crescent';
  if (phase < 0.28) return 'First quarter';
  if (phase < 0.47) return 'Waxing gibbous';
  if (phase < 0.53) return 'Full moon';
  if (phase < 0.72) return 'Waning gibbous';
  if (phase < 0.78) return 'Last quarter';
  return 'Waning crescent';
}
