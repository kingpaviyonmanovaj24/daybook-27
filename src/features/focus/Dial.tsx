import { memo, useEffect, useRef, type ReactNode } from 'react';
import { cn, tintVar } from '../../ui/cn';

/** Everything is drawn in a square of 400, so a circle stays a circle at any size. */
const C = 200;
const R = 172;

/**
 * A round face of glass with a ring around it. The square is as wide as its place allows, up to a limit,
 * and always exactly as high as it is wide. What is passed in stands precisely in the middle.
 */
function Face({ children, above, below, ring, label }: { children: ReactNode; above?: ReactNode; below?: ReactNode; ring: ReactNode; label?: string }) {
  return (
    <div className="dial relative mx-auto aspect-square w-[min(100%,25rem)] shrink-0" aria-label={label}>
      <div aria-hidden className="dial-glass absolute inset-[11%] rounded-full" />
      <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <Marks />
        {ring}
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
      {above && <div className="absolute inset-x-[22%] top-[25%] text-center">{above}</div>}
      {below && <div className="absolute inset-x-[19%] top-[64%] text-center">{below}</div>}
    </div>
  );
}

/** Sixty small marks inside the ring, every fifth a little longer. */
const Marks = memo(function Marks() {
  return (
    <g stroke="var(--ink)" strokeLinecap="round">
      {Array.from({ length: 60 }, (_, i) => (
        <line key={i} x1={C} x2={C} y1={C - 150} y2={C - (i % 5 ? 146 : 142)} strokeWidth={i % 5 ? 1.2 : 2} strokeOpacity={i % 5 ? 0.2 : 0.42} transform={`rotate(${i * 6} ${C} ${C})`} />
      ))}
    </g>
  );
});

/**
 * The session as one turn around the circle. `read` says how much of it is behind, from 0 to 1. While it runs the
 * ring is drawn on every frame, straight to the page, so it glides instead of stepping once a second.
 */
export function SessionDial({ read, running, still, tint, done, children, above, below }: { read: () => number; running: boolean; still?: boolean; tint: string; /** Counts finished sessions, to close the ring with a flourish. */ done: number; children: ReactNode; above?: ReactNode; below?: ReactNode }) {
  const arc = useRef<SVGCircleElement>(null);
  const head = useRef<SVGGElement>(null);
  const burst = useRef<SVGGElement>(null);
  const color = tintVar(tint);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const v = Math.max(0, Math.min(1, read()));
      arc.current?.setAttribute('stroke-dashoffset', String(1 - v));
      arc.current?.setAttribute('opacity', v > 0 ? '1' : '0');
      head.current?.setAttribute('transform', `rotate(${(v * 360).toFixed(3)} ${C} ${C})`);
      if (running) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  });
  const before = useRef(done);
  useEffect(() => {
    if (done <= before.current) return void (before.current = done);
    before.current = done;
    const el = burst.current;
    if (!el) return;
    el.dataset.on = '';
    const t = setTimeout(() => delete el.dataset.on, 1800);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <Face
      above={above}
      below={below}
      ring={
        <>
          <defs>
            <radialGradient id="dial-glow">
              <stop offset="0" stopColor={color} stopOpacity="0.5" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r={R} fill="none" stroke={color} strokeOpacity="0.17" strokeWidth="10" />
          <circle ref={arc} cx={C} cy={C} r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" transform={`rotate(-90 ${C} ${C})`} />
          <g ref={head} style={{ opacity: still ? 0.6 : 1, transition: 'opacity 0.5s' }}>
            <circle cx={C} cy={C - R} r="26" fill="url(#dial-glow)" />
            <circle cx={C} cy={C - R} r="9" fill={color} />
            <circle cx={C} cy={C - R} r="4" fill="white" fillOpacity="0.85" />
          </g>
          <g ref={burst} className="dial-burst" fill="none" stroke={color}>
            <circle cx={C} cy={C} r={R} strokeWidth="5" />
            <circle cx={C} cy={C} r={R} strokeWidth="3" />
          </g>
        </>
      }
    >
      {children}
    </Face>
  );
}

/** Sixty marks for sixty seconds, all the way round. */
export function SecondsDial({ second, tint, children }: { second: number; tint: string; children: ReactNode }) {
  return (
    <Face
      ring={
        <g strokeLinecap="round">
          {Array.from({ length: 60 }, (_, i) => {
            const on = i <= second;
            return <line key={i} x1={C} x2={C} y1={C - R - 7} y2={C - R + (i % 5 ? 4 : 9)} stroke={on ? tintVar(tint) : 'var(--ink)'} strokeOpacity={on ? 1 : 0.2} strokeWidth={i % 5 ? 3 : 4.5} transform={`rotate(${i * 6} ${C} ${C})`} className={cn('[transition:stroke-opacity_0.3s]')} />;
          })}
        </g>
      }
    >
      {children}
    </Face>
  );
}
