import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSidebar } from '../../app/Sidebar';
import { apart, BigEmoji } from './Emoji';
import { wordsFor } from '../../data/cheers';
import { leave, useStage } from '../../scene/stage';
import { useDiary } from '../../logic/diary';
import { dayJourney, STAGES, yearJourney } from '../../logic/journey';
import { cn } from '../../ui/cn';
import { Count } from '../../ui/display';

/** What is said while the climb is shown in place of the page. A tap anywhere, or Escape, goes straight back. */
export function Mountain() {
  const phase = useStage((s) => s.phase);
  const shown = phase === 'lift' || phase === 'play';
  return shown ? <Caption /> : null;
}

function Caption() {
  const { mode, from, phase, cheer } = useStage();
  const diary = useDiary();
  const narrow = useSidebar((s) => s.narrow);
  const kind = cheer?.kind ?? 'task';
  const [line, setLine] = useState(() => ({ kind, words: wordsFor(kind) }));
  if (line.kind !== kind) setLine({ kind, words: wordsFor(kind) });
  const journey = mode === 'day' ? dayJourney(diary, diary.today) : yearJourney(diary);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      leave();
    };
    addEventListener('keydown', keys, { capture: true });
    return () => removeEventListener('keydown', keys, { capture: true });
  }, []);
  return (
    <div className="fixed inset-0 z-20 text-sky-ink" onClick={leave}>
      <div className={cn('mountain-words flex h-full flex-col px-5 pt-20 pb-28 sm:px-8 lg:pt-[6.5rem] lg:pr-12 lg:pb-12', narrow ? 'lg:pl-[calc(88px+2rem)]' : 'lg:pl-[calc(246px+2rem)]')}>
        <div role="status">
          <p className="text-[1rem]">{mode === 'day' ? 'Today’s climb' : 'The climb of 2027'}</p>
          <p className="mt-3 max-w-[13ch] font-serif text-[clamp(2rem,1.3rem+2.6vw,3.6rem)] leading-[1.08] font-medium tracking-[-0.02em]">{apart(line.words).words}</p>
          <BigEmoji key={line.words} emoji={apart(line.words).emoji} className="mt-4 text-[clamp(3rem,2.4rem+2vw,4.4rem)]" />
          {cheer?.title && <p className="mt-4 max-w-[24rem] text-[1rem] text-sky-ink-2">{cheer.title}</p>}
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={leave} className="glass inline-flex h-11 items-center gap-2 !rounded-control px-4 text-[0.92rem] text-ink">
            <ArrowLeft size={16} strokeWidth={1.8} aria-hidden /> Back now
          </button>
          <div className="glass flex items-center gap-4 rounded-[18px] px-4 py-3 text-ink">
            <span className="t-figure text-[1.7rem] leading-none">
              <Count value={phase === 'play' ? journey.percent : Math.floor(from * 100 + 1e-9)} />
              <span className="text-[1rem] text-ink-3">%</span>
            </span>
            <span className="leading-tight">
              <span className="block text-[0.95rem] font-medium">{STAGES[journey.stage].name}</span>
              <span className="t-note">
                {journey.done.length} of {journey.waypoints.length} {mode === 'day' ? 'steps today' : 'milestones reached'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
