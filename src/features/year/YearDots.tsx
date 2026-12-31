import { Popover as RPopover } from 'radix-ui';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { DayDetail } from './DayDetail';
import { YearGrid } from './YearGrid';
import type { DateKey, MonthKey } from '../../lib/dates';
import type { Diary } from '../../logic/diary';
import type { Lens } from '../../logic/score';

/** The map of the year, with the day behind each dot one click away. */
export function YearDots({ diary, lens, layout, notes }: { diary: Diary; lens: Lens; layout?: 'year' | 'months'; notes?: Record<MonthKey, string> }) {
  const go = useNavigate();
  const [open, setOpen] = useState<DateKey | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const show = (date: DateKey, el: HTMLElement) => {
    anchor.current = el;
    setOpen((now) => (now === date ? null : date));
  };
  return (
    <>
      <YearGrid diary={diary} lens={lens} open={open} onOpen={show} layout={layout} notes={notes} onMonth={(m) => go(`/calendar?view=month&date=${m}-01`)} />
      <RPopover.Root open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <RPopover.Anchor virtualRef={anchor as React.RefObject<HTMLElement>} />
        <RPopover.Portal>
          {open && (
            <RPopover.Content
              key={open}
              side="bottom"
              sideOffset={8}
              collisionPadding={12}
              aria-label="Day details"
              className="popover glass-solid thin-bar z-[70] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-5 focus:outline-none"
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                anchor.current?.focus({ preventScroll: true });
              }}
            >
              <DayDetail date={open} onClose={() => setOpen(null)} />
            </RPopover.Content>
          )}
        </RPopover.Portal>
      </RPopover.Root>
    </>
  );
}
