import { motion } from 'motion/react';
import { useMemo } from 'react';
import type { Unit } from '../../logic/goals';

const W = 640;
const H = 150;
const rise = (t: number) => H - 14 - (H - 40) * (0.1 + 0.9 * t ** 1.12) - Math.sin(t * 9.2 + 0.7) * 6 * (1 - t) - Math.sin(t * 21) * 2.2 * (1 - t);

/** The goal as an elevation profile: every milestone a point on the slope, filled as far as the work has reached. */
export function Profile({ units, value }: { units: Unit[]; value: number }) {
  const { line, area } = useMemo(() => {
    const pts = Array.from({ length: 97 }, (_, i) => `${((i / 96) * W).toFixed(1)} ${rise(i / 96).toFixed(1)}`);
    return { line: `M${pts.join('L')}`, area: `M0 ${H}L${pts.join('L')}L${W} ${H}Z` };
  }, []);
  const n = units.length;
  const spot = Math.max(0.012, Math.min(0.988, value));
  return (
    <svg viewBox={`-10 0 ${W + 20} ${H + 4}`} className="block w-full" role="img" aria-label={`${Math.round(value * 100)} percent of the way up, ${units.filter((u) => u.done).length} of ${n} milestones reached`}>
      <defs>
        <linearGradient id="slope" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.3" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0.03" />
        </linearGradient>
        <clipPath id="walked">
          <motion.rect y="-10" height={H + 20} x="-10" initial={false} animate={{ width: 10 + value * W }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
        </clipPath>
      </defs>
      <path d={area} fill="var(--ink)" opacity="0.05" />
      <path d={area} fill="url(#slope)" clipPath="url(#walked)" />
      <path d={line} fill="none" stroke="var(--ink)" strokeOpacity="0.25" strokeWidth="1.6" strokeDasharray="1 5" strokeLinecap="round" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" clipPath="url(#walked)" />
      {units.map((u, i) => {
        const t = (i + 1) / n;
        const x = t * W;
        const y = rise(t);
        return (
          <g key={u.id} transform={`translate(${x} ${y})`}>
            <title>{`${u.label}, ${Math.round(u.value * 100)}%`}</title>
            {u.done && <path d="M0-4V-25M.5-24.500 12-20.500.5-16.500Z" stroke="var(--accent)" strokeWidth="1.500" fill="var(--accent)" strokeLinejoin="round" />}
            <circle r="4.600" fill={u.done ? 'var(--accent)' : 'var(--solid)'} stroke={u.done ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth="1.600" />
            <text y="20" textAnchor={i === n - 1 ? 'end' : 'middle'} className="fill-ink-3 font-mono text-[10.500px]">
              {i + 1}
            </text>
          </g>
        );
      })}
      {value > 0 && value < 1 && (
        <motion.g initial={false} animate={{ x: spot * W, y: rise(spot) }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}>
          <circle r="8.500" fill="var(--accent)" opacity="0.2" />
          <circle r="4.200" fill="var(--accent)" stroke="var(--solid)" strokeWidth="1.600" />
        </motion.g>
      )}
    </svg>
  );
}
