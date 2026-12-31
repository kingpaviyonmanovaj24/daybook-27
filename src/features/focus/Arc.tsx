import { memo } from 'react';
import { tintVar } from '../../ui/cn';

const CX = 450;
const BASE = 292;
const RX = 408;
const RY = 236;
/** A point on the path of the sun, from the left horizon (0) to the right one (1). */
const at = (v: number): [number, number] => {
  const a = Math.PI * (1 - v);
  return [CX + RX * Math.cos(a), BASE - RY * Math.sin(a)];
};
const FAR = `M0 300 L0 268 L70 246 L128 262 L196 232 L252 258 L330 222 L392 250 L450 236 L520 262 L604 226 L668 254 L742 230 L806 258 L862 240 L900 252 L900 300Z`;
const NEAR = `M0 300 L0 286 L84 272 L170 288 L268 266 L362 286 L470 274 L566 290 L660 268 L760 288 L848 274 L900 284 L900 300Z`;

/** The session as a day in small: the light rises when it begins and has crossed the ridge when it ends. */
export function SunArc({ value, tint, still }: { value: number; tint: string; still?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  const [x, y] = at(v);
  const [x0, y0] = at(0);
  const [x1, y1] = at(1);
  const color = tintVar(tint);
  return (
    <svg viewBox="0 0 900 300" className="block w-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id="glow">
          <stop offset="0" stopColor={color} stopOpacity="0.42" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="horizon" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="284" y2="300">
          <stop offset="0" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="above" maskUnits="userSpaceOnUse" x="-40" y="-20" width="980" height="320">
          <rect x="-40" y="-20" width="980" height="320" fill="url(#horizon)" />
        </mask>
      </defs>
      <path d={`M${x0} ${y0}A${RX} ${RY} 0 0 1 ${x1} ${y1}`} fill="none" stroke="var(--ink)" strokeOpacity="0.26" strokeWidth="1.5" strokeDasharray="1.5 9" strokeLinecap="round" />
      {v > 0 && <path d={`M${x0} ${y0}A${RX} ${RY} 0 0 1 ${x} ${y}`} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />}
      <g mask="url(#above)" opacity={still ? 0.55 : 1} style={{ transition: 'opacity 0.5s' }}>
        <circle cx={x} cy={y} r="58" fill="url(#glow)" />
        <circle cx={x} cy={y} r="15" fill={color} />
        <circle cx={x} cy={y} r="15" fill="white" opacity="0.28" />
      </g>
      <Ridge />
    </svg>
  );
}
const Ridge = memo(function Ridge() {
  return (
    <>
      <defs>
        <linearGradient id="haze" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.2" stopColor="white" />
          <stop offset="0.8" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sink" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0.45" stopColor="black" stopOpacity="0" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id="far-away" maskUnits="userSpaceOnUse" x="0" y="200" width="900" height="100">
          <rect x="0" y="200" width="900" height="100" fill="url(#haze)" />
          <rect x="0" y="200" width="900" height="100" fill="url(#sink)" />
        </mask>
      </defs>
      <g mask="url(#far-away)">
        <path d={FAR} fill="var(--ink)" opacity="0.13" />
        <path d={NEAR} fill="var(--ink)" opacity="0.18" />
      </g>
    </>
  );
});

/** Sixty marks for sixty seconds, on the same curve. */
export function SecondsArc({ second, tint }: { second: number; tint: string }) {
  return (
    <svg viewBox="0 0 900 300" className="block w-full" aria-hidden>
      {Array.from({ length: 61 }, (_, i) => {
        const a = Math.PI * (1 - i / 60);
        const long = i % 5 === 0;
        const k = long ? 0.93 : 0.96;
        return (
          <line
            key={i}
            x1={CX + RX * Math.cos(a)}
            y1={BASE - RY * Math.sin(a)}
            x2={CX + RX * k * Math.cos(a)}
            y2={BASE - RY * k * Math.sin(a)}
            stroke={i <= second ? tintVar(tint) : 'var(--ink)'}
            strokeOpacity={i <= second ? 1 : 0.24}
            strokeWidth={long ? 2.5 : 1.5}
            strokeLinecap="round"
            style={{ transition: 'stroke-opacity 0.3s' }}
          />
        );
      })}
      <Ridge />
    </svg>
  );
}
