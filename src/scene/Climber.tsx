import { animate } from 'motion/react';
import { useEffect, useRef } from 'react';
import { spotAt } from './trail';
import type { Mode } from './look';

/**
 * The person on the path. Moves along the real trail when progress changes, and stands still otherwise.
 * Written straight to the DOM so a climb does not re-render anything.
 */
export function Climber({ mode, progress, dark }: { mode: Mode; progress: number; dark: boolean }) {
  const ref = useRef<SVGGElement>(null);
  const at = useRef<{ mode: Mode; p: number } | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const place = (p: number) => {
      const s = spotAt(mode, p);
      el.setAttribute('transform', `translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) scale(${(s.scale * s.facing).toFixed(3)} ${s.scale.toFixed(3)})`);
    };
    const from = at.current;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calm !== undefined;
    if (!from || from.mode !== mode || still || document.hidden || from.p === progress) {
      at.current = { mode, p: progress };
      place(progress);
      return;
    }
    el.dataset.walking = '';
    const walk = animate(from.p, progress, {
      duration: Math.min(4.5, 1.3 + Math.abs(progress - from.p) * 7),
      ease: [0.45, 0.05, 0.35, 1],
      onUpdate: (p) => {
        at.current = { mode, p };
        place(p);
      },
      onComplete: () => delete el.dataset.walking,
    });
    return () => {
      walk.stop();
      delete el.dataset.walking;
    };
  }, [mode, progress]);

  const coat = 'var(--flag)';
  const dim = dark ? '#0d1626' : '#2a2f36';
  const pack = dark ? '#22304a' : '#454b4a';
  return (
    <g ref={ref} className="climber">
      {dark && <circle cx="7" cy="-25" r="64" fill="url(#lamp)" />}
      <ellipse cx="0" cy="0.4" rx="8.5" ry="1.9" fill="#000" opacity={dark ? 0.35 : 0.22} />
      <g className="climber-body" strokeLinecap="round" strokeLinejoin="round">
        {/* pole, planted ahead */}
        <path d="M9.6-20.6 12.6-.2" stroke={dim} strokeWidth="1.1" />
        {/* far leg */}
        <path className="climber-leg climber-leg-b" d="M-.8-17.5-2.6-9.4-6-.6h3.4" stroke={dim} strokeWidth="3.9" fill="none" opacity="0.82" />
        {/* near leg */}
        <path className="climber-leg climber-leg-a" d="M.6-17.5 4.4-9.6 3.4-.6h3.5" stroke={dim} strokeWidth="4.2" fill="none" />
        {/* pack with a rolled mat */}
        <path d="M-8.6-29.4c-1.2 3-1.5 7.6-.9 11.2.2 1.2 1.2 1.9 2.4 1.8l3.6-.4.8-13.4-3.4-.9c-1.1-.3-2.1.6-2.5 1.7Z" fill={pack} />
        <rect x="-9.6" y="-32.4" width="7.4" height="3" rx="1.5" fill={dark ? '#5a6b88' : '#8a8f7c'} transform="rotate(8 -6 -31)" />
        {/* coat, leaning into the slope */}
        <path d="M-2.6-31.2c1.9-1.5 4.9-1.3 6.1.7 1 1.8.8 7.8.1 13.6-2.2.9-4.9 1-7.1.2-.5-5.2-.6-12.9.9-14.5Z" fill={coat} />
        {/* arm reaching for the pole */}
        <path d="M2.6-28.4 6.4-23.4 9.6-21" stroke={coat} strokeWidth="3.1" fill="none" />
        <circle cx="9.8" cy="-20.8" r="1.25" fill={dark ? '#c9a98a' : '#b98a67'} />
        {/* head and hat */}
        <circle cx="2.8" cy="-34.9" r="3.05" fill={dark ? '#c9a98a' : '#b98a67'} />
        <path d="M-.5-35.6c.1-2.9 1.7-4.2 3.6-4.1 1.9.1 3.2 1.4 3.1 3.6-2.1-.5-4.6-.4-6.7.5Z" fill={dim} />
        {dark && <circle cx="6" cy="-36.4" r="1.1" fill="#fff3d6" />}
      </g>
    </g>
  );
}
