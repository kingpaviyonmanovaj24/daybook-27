import { animate } from 'motion/react';
import { useEffect, useId, useRef } from 'react';

/** A glass that really holds the amount logged. The surface moves only while the level is changing. */
export function WaterGlass({ ml, target, size = 160 }: { ml: number; target: number | null; size?: number }) {
  const id = useId();
  const level = target ? Math.min(1, ml / target) : Math.min(0.9, ml / 3000);
  const front = useRef<SVGPathElement>(null);
  const back = useRef<SVGPathElement>(null);
  const at = useRef(0);
  useEffect(() => {
    const draw = (l: number, swell: number, t: number) => {
      const y = 118 - l * 100;
      const wave = (phase: number, h: number) => {
        let d = `M0 130V${(y + Math.sin(phase) * h).toFixed(2)}`;
        for (let x = 0; x <= 100; x += 5) d += `L${x} ${(y + Math.sin(phase + x * 0.075) * h).toFixed(2)}`;
        return `${d}V130Z`;
      };
      front.current?.setAttribute('d', wave(t, 1.1 + swell * 4.2));
      back.current?.setAttribute('d', wave(t * 0.8 + 2.4, 1.4 + swell * 5));
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calm !== undefined || document.hidden;
    const from = at.current;
    if (still || from === level) {
      at.current = level;
      draw(level, 0, 0.6);
      return;
    }
    const run = animate(0, 1, {
      duration: 2.1,
      ease: 'linear',
      onUpdate: (p) => {
        const l = from + (level - from) * (1 - (1 - Math.min(1, p * 1.5)) ** 3);
        at.current = l;
        draw(l, Math.sin(Math.PI * Math.min(1, p * 1.05)) * (1 - p), 0.6 + p * 11);
      },
    });
    return () => run.stop();
  }, [level]);
  const pct = Math.round(level * 100);
  return (
    <svg viewBox="0 0 100 128" height={size} width={(size * 100) / 128} role="img" aria-label={target ? `${pct} percent of the daily water target` : `${ml} millilitres`} className="shrink-0">
      <defs>
        <clipPath id={`${id}g`}>
          <path d="M9 6H91L83.5 113a9 9 0 0 1-9 8.4H25.500a9 9 0 0 1-9-8.400Z" />
        </clipPath>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--blue)" stopOpacity="0.62" />
          <stop offset="1" stopColor="var(--blue)" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}g)`}>
        <rect width="100" height="128" fill="var(--blue)" opacity="0.09" />
        <path ref={back} fill="var(--blue)" opacity="0.32" />
        <path ref={front} fill={`url(#${id}w)`} />
        <path d="M20 14 26 108" stroke="#fff" strokeOpacity="0.28" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path d="M9 6 16.500 113a9 9 0 0 0 9 8.400h49a9 9 0 0 0 9-8.400L91 6" fill="none" stroke="var(--ink)" strokeOpacity="0.4" strokeWidth="1.800" strokeLinecap="round" />
      {target &&
        [0.25, 0.5, 0.75].map((m) => <path key={m} d={`M${89.200 - m * 7} ${118 - m * 100}h-6`} stroke="var(--ink)" strokeOpacity="0.32" strokeWidth="1.200" />)}
    </svg>
  );
}
