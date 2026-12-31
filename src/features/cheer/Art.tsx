import { Figure } from '../../scene/Figure';
import type { CheerKind } from '../../lib/cheer';

/** A small picture beside a kind word: the climber on a ledge, a drop, a sprout or a ring that closes. */
export function Art({ kind }: { kind: CheerKind }) {
  if (kind === 'water')
    return (
      <svg viewBox="0 0 48 48" className="cheer-art size-11 shrink-0" aria-hidden>
        <g fill="none" stroke="var(--blue)" strokeWidth="1.5">
          <ellipse className="cheer-ripple" cx="24" cy="38" rx="9" ry="2.6" />
          <ellipse className="cheer-ripple [animation-delay:0.35s]" cx="24" cy="38" rx="9" ry="2.6" />
        </g>
        <path className="cheer-drop" d="M24 7c5.600 8 9.600 13 9.600 18.400a9.600 9.600 0 0 1-19.200 0C14.400 20 18.400 15 24 7Z" fill="var(--blue)" />
        <path className="cheer-drop" d="M19 25.500c0 3 1.700 5 4.200 5.700" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.700" strokeLinecap="round" />
      </svg>
    );
  if (kind === 'habit')
    return (
      <svg viewBox="0 0 48 48" className="cheer-art size-11 shrink-0" fill="none" strokeLinecap="round" aria-hidden>
        <path d="M11 40c7-3.500 19-3.500 26 0" stroke="var(--ink-3)" strokeWidth="1.800" />
        <g className="cheer-sprout">
          <path d="M24 38V21" stroke="var(--sage)" strokeWidth="2.200" />
          <path d="M24 27c-1-6-6-9-12-8.500C12.500 25 17 28.500 24 27Z" fill="var(--sage)" />
          <path d="M24 22c.500-7 5.500-11 12.500-11C37 18 32 22.500 24 22Z" fill="var(--sage)" opacity="0.8" />
        </g>
      </svg>
    );
  if (kind === 'focus')
    return (
      <svg viewBox="0 0 48 48" className="cheer-art size-11 shrink-0" fill="none" aria-hidden>
        <circle cx="24" cy="24" r="16" stroke="var(--amber)" strokeOpacity="0.25" strokeWidth="3.500" />
        <circle className="cheer-ring" cx="24" cy="24" r="16" stroke="var(--amber)" strokeWidth="3.500" strokeLinecap="round" pathLength={1} strokeDasharray="1 1" transform="rotate(-90 24 24)" />
        <path className="cheer-tick" d="m17.500 24.500 4.500 4.500 8.500-9.500" stroke="var(--amber)" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" />
      </svg>
    );
  const great = kind === 'day' || kind === 'milestone' || kind === 'goal' || kind === 'summit';
  return (
    <svg viewBox="0 0 48 48" className="cheer-art size-11 shrink-0 overflow-visible" aria-hidden>
      <path d="M2 45 17 31l6 4 8-6.500L46 45Z" fill="var(--ink)" opacity="0.14" />
      <path d="M9 45c4-7 11-6 13-9" fill="none" stroke="var(--accent)" strokeWidth="1.500" strokeDasharray="0.500 3.500" strokeLinecap="round" />
      <g transform="translate(24 36) scale(0.78)" className="climber" data-dance={great ? 'big' : 'small'}>
        <Figure dark={false} soft />
      </g>
    </svg>
  );
}
