import { Flag } from 'lucide-react';
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useRow } from '../../data/store';
import type { Goal, VisionItem } from '../../data/types';
import { shortDate } from '../../lib/dates';
import { useDiary } from '../../logic/diary';
import { goalProgress } from '../../logic/goals';
import { tintVar } from '../../ui/cn';
import { CoverArt } from '../../ui/Cover';

/** Each part of life has its own pin, so the board can be read from across the room. */
export const PIN: Record<VisionItem['area'], string> = { career: 'blue', health: 'sage', lifestyle: 'amber', travel: 'clay', growth: 'rose', experiences: 'stone' };

/** Words at the largest size that still fits their paper. */
function Fit({ most, least = 11, children, watch }: { most: number; least?: number; children: ReactNode; watch: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      let low = least;
      let high = most;
      for (let i = 0; i < 7; i++) {
        const mid = (low + high) / 2;
        el.style.fontSize = `${mid}px`;
        if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) low = mid;
        else high = mid;
      }
      el.style.fontSize = `${low.toFixed(1)}px`;
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    let live = true;
    void document.fonts.ready.then(() => live && fit());
    return () => {
      live = false;
      seen.disconnect();
    };
  }, [most, least, watch]);
  return (
    <div ref={box} className="min-h-0 w-full flex-1 overflow-hidden leading-[1.35]">
      <div className="flex min-h-full flex-col justify-center">{children}</div>
    </div>
  );
}

function GoalLine({ goal }: { goal: Goal }) {
  const diary = useDiary();
  const p = goalProgress(diary, goal);
  return (
    <div className="mt-2 shrink-0 text-[13px]">
      <div className="h-[5px] overflow-hidden rounded-full bg-current/15">
        <div className="h-full rounded-full bg-current/75" style={{ width: `${p.percent}%` }} />
      </div>
      <p className="mt-1.5 flex justify-between font-mono text-[12px] opacity-80">
        <span>{goal.status === 'completed' ? 'Reached' : `${p.percent}%`}</span>
        <span>{shortDate(goal.targetDate)}</span>
      </p>
    </div>
  );
}

/** What is printed or written on a card. Sizes are in board units. */
export const Face = memo(function Face({ item }: { item: VisionItem }) {
  const goal = useRow('goals', item.goalId) as Goal | undefined;
  const print = item.kind === 'image' || item.kind === 'destination';
  const cover = item.mediaId ?? (item.kind === 'goal' ? (goal?.coverId ?? null) : null);
  const drawn = item.kind === 'destination' ? 'coast' : item.kind === 'goal' && goal ? goal.cover : null;
  const picture = (cover || drawn) && (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-[2px]" style={{ flexBasis: print ? '70%' : '44%' }}>
      <div className="absolute inset-0">
        <CoverArt coverId={cover} cover={drawn ?? 'ridge'} seed={item.id} alt={item.title} />
      </div>
    </div>
  );
  const title = item.title || (item.kind === 'goal' ? goal?.title : '') || '';
  let body: ReactNode;
  if (item.kind === 'image')
    body = (
      <>
        {picture}
        {title && <p className="shrink-0 truncate pt-2.5 text-center font-serif text-[16px] italic">{title}</p>}
      </>
    );
  else if (item.kind === 'destination')
    body = (
      <>
        {picture}
        <div className="shrink-0 px-1 pt-2.5 pb-0.5">
          <p className="truncate font-serif text-[clamp(17px,8cqw,30px)] leading-tight">{title}</p>
          {item.text && <p className="mt-1 line-clamp-2 text-[14px] leading-snug opacity-80">{item.text}</p>}
        </div>
      </>
    );
  else
    body = (
      <>
        {picture}
        {item.kind === 'milestone' && !picture && <Flag size={18} strokeWidth={1.6} className="mb-1.5 shrink-0" aria-hidden />}
        <Fit most={item.kind === 'quote' ? 42 : item.kind === 'career' ? 40 : 34} watch={`${title}|${item.text}|${!!picture}`}>
          {item.kind === 'quote' ? (
            <>
              <p className="font-serif whitespace-pre-line italic">{item.text}</p>
              {title && <p className="mt-[0.5em] text-[0.58em] opacity-75">{title}</p>}
            </>
          ) : (
            <>
              <p className="font-serif leading-[1.18] font-medium">{title}</p>
              {item.text && <p className="mt-[0.45em] text-[0.56em] leading-[1.45] whitespace-pre-line opacity-82">{item.text}</p>}
            </>
          )}
        </Fit>
        {item.kind === 'goal' && goal && <GoalLine goal={goal} />}
      </>
    );
  return (
    <div className="board-paper" data-paper={print ? 'ivory' : item.paper} data-hold={print ? 'tape' : 'pin'} style={{ '--pin': tintVar(PIN[item.area]) } as React.CSSProperties}>
      <div className={print ? 'flex size-full flex-col p-[11px]' : 'flex size-full flex-col px-[20px] pt-[24px] pb-[16px]'}>{body}</div>
    </div>
  );
});
