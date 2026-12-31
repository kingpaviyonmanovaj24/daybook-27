import { memo } from 'react';
import { rng, seedOf } from '../scene/random';
import { Photo } from './photo';
import { cn } from './cn';

/** Drawn covers, so a goal or an entry looks like itself before it has a photo. */
const COVERS: Record<string, { label: string; sky: [string, string]; land: string[]; sun?: [x: number, y: number, r: number, c: string]; rough: number; lift: number }> = {
  ridge: { label: 'Ridge', sky: ['#a9c2cf', '#f0dfc0'], land: ['#9fb0b1', '#6f8a86', '#456560', '#27443f'], sun: [0.72, 0.36, 26, '#fff1cc'], rough: 1, lift: 0.42 },
  dawn: { label: 'Dawn', sky: ['#5f7fa8', '#f6c897'], land: ['#c79c86', '#8f7472', '#57556a', '#2f3850'], sun: [0.3, 0.52, 34, '#ffe3aa'], rough: 0.7, lift: 0.5 },
  dusk: { label: 'Dusk', sky: ['#33415f', '#d98f72'], land: ['#9a6a66', '#6a4c5a', '#40384e', '#212639'], sun: [0.64, 0.58, 30, '#ffc989'], rough: 0.85, lift: 0.48 },
  river: { label: 'River', sky: ['#bcd8dc', '#eef1dc'], land: ['#a9c4a8', '#7ba285', '#4d7d69', '#285848'], rough: 0.4, lift: 0.4 },
  terraces: { label: 'Terraces', sky: ['#e6d9b4', '#f6ecd0'], land: ['#c9b778', '#a49a58', '#77803f', '#4b5e34'], rough: 0.22, lift: 0.34 },
  strata: { label: 'Strata', sky: ['#d8d3c6', '#ece4d3'], land: ['#c6b094', '#a88468', '#7e5d4d', '#4d3d3a'], rough: 0.14, lift: 0.3 },
  contours: { label: 'Contours', sky: ['#cfdbe6', '#e9eef0'], land: ['#a8bfd2', '#7799b6', '#4b7295', '#28496b'], rough: 0.55, lift: 0.4 },
  coast: { label: 'Coast', sky: ['#9cc7dc', '#f2e7cf'], land: ['#7fb2c6', '#4f8ea8', '#2f6b86', '#dcc79d'], sun: [0.8, 0.3, 22, '#fff4d8'], rough: 0.2, lift: 0.5 },
  night: { label: 'Night', sky: ['#0d1830', '#31486f'], land: ['#33496e', '#22355a', '#152545', '#0a1429'], sun: [0.74, 0.28, 15, '#eee9d8'], rough: 0.95, lift: 0.46 },
};
export const COVER_LIST = Object.entries(COVERS).map(([id, c]) => ({ id, label: c.label }));

export const Cover = memo(function Cover({ name, seed = '', className }: { name: string; seed?: string; className?: string }) {
  const c = COVERS[name] ?? COVERS.ridge!;
  const r = rng(seedOf(name + seed));
  const W = 400;
  const H = 200;
  const id = `cv-${name}-${seedOf(name + seed).toString(36)}`;
  const layers = c.land.map((fill, n) => {
    const base = H * (c.lift + n * (0.92 - c.lift) * 0.31);
    const amp = 34 * c.rough * (1 - n * 0.14) + 5;
    const waves = Array.from({ length: 6 }, (_, k) => ({ f: (0.6 + k * 0.85 + r()) * 0.016, p: r() * 6.28, a: amp / (1 + k * (1.5 - c.rough * 0.7)) }));
    let d = `M0 ${H}`;
    for (let x = 0; x <= W; x += 5) {
      let y = base;
      for (const w of waves) y += (c.rough > 0.6 ? 1 - Math.abs(Math.sin(x * w.f + w.p)) * 2 : Math.sin(x * w.f + w.p)) * w.a * 0.62;
      d += `L${x} ${y.toFixed(1)}`;
    }
    return <path key={n} d={`${d}L${W} ${H}Z`} fill={fill} />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={cn('block size-full', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[0]} />
          <stop offset="0.75" stopColor={c.sky[1]} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id})`} />
      {c.sun && (
        <>
          <circle cx={c.sun[0] * W} cy={c.sun[1] * H} r={c.sun[2] * 2.1} fill={c.sun[3]} opacity="0.22" />
          <circle cx={c.sun[0] * W} cy={c.sun[1] * H} r={c.sun[2] * 0.72} fill={c.sun[3]} />
        </>
      )}
      {layers}
    </svg>
  );
});

/** A chosen photo if there is one, otherwise the drawn cover. */
export function CoverArt({ coverId, cover, seed, alt = '', className }: { coverId: string | null; cover: string; seed: string; alt?: string; className?: string }) {
  return coverId ? <Photo id={coverId} alt={alt} className={cn('size-full object-cover', className)} /> : <Cover name={cover} seed={seed} className={className} />;
}
