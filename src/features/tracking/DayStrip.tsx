import { useClock } from '../../lib/clock';
import { clockTime, fromMinutes, toMinutes, type DateKey } from '../../lib/dates';
import type { Diary } from '../../logic/diary';
import { lanesOf } from '../../logic/tracking';
import { cn, tintVar } from '../../ui/cn';
import { Tip } from '../../ui/overlay';

const HOURS = [0, 6, 12, 18, 24];
const at = (m: number) => `${(m / 1440) * 100}%`;

/** A day from midnight to midnight: when things happened, one line for each kind. */
export function DayStrip({ diary, date }: { diary: Diary; date: DateKey }) {
  const { timeFormat } = diary.settings;
  const now = useClock((c) => c.time);
  const lanes = lanesOf(diary, date);
  const clock = (m: number) => clockTime(fromMinutes(Math.min(1439, Math.round(m))), timeFormat);
  const say = (from: number, to: number) => (from === to ? clock(from) : `${clock(from)} to ${to >= 1440 ? 'midnight' : clock(to)}`);
  return (
    <div className="grid grid-cols-[4.2rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
      {lanes.map((lane) => (
        <div key={lane.id} className="contents">
          <span className={cn('flex h-9 items-center text-[0.88rem]', lane.marks.length ? 'text-ink' : 'text-ink-3')}>{lane.label}</span>
          <div className="relative h-9 border-b">
            {HOURS.slice(1, -1).map((h) => (
              <span key={h} className="absolute inset-y-0 w-px bg-line" style={{ left: at(h * 60) }} aria-hidden />
            ))}
            <ul aria-label={lane.label}>
              {lane.marks.map((m) => {
                const point = m.from === m.to;
                return (
                  <li key={m.id}>
                    <Tip label={`${m.label}, ${say(m.from, m.to)}`}>
                      <span
                        tabIndex={0}
                        role="img"
                        aria-label={`${m.label}, ${say(m.from, m.to)}`}
                        className={cn('absolute top-1/2 -translate-y-1/2', point ? 'grid size-6 -translate-x-1/2 place-items-center rounded-full' : 'flex h-6 min-w-[5px] items-center')}
                        style={point ? { left: at(m.from) } : { left: at(m.from), width: at(m.to - m.from) }}
                      >
                        <span className={point ? 'size-2.5 rounded-full ring-2 ring-solid' : 'h-3 w-full rounded-[4px]'} style={{ background: tintVar(lane.tint) }} />
                      </span>
                    </Tip>
                  </li>
                );
              })}
            </ul>
            {date === diary.today && <span className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: at(toMinutes(now)) }} aria-hidden />}
          </div>
        </div>
      ))}
      <span />
      <div className="t-note relative mt-1.5 h-5" aria-hidden>
        {HOURS.map((h) => (
          <span key={h} className={cn('absolute whitespace-nowrap', h === 0 ? 'max-sm:hidden' : h === 24 ? '-translate-x-full max-sm:hidden' : '-translate-x-1/2')} style={{ left: at(h * 60) }}>
            {h % 24 === 0 ? 'midnight' : h === 12 ? 'noon' : timeFormat === '24h' ? clock(h * 60) : clock(h * 60).replace(':00', '')}
          </span>
        ))}
      </div>
    </div>
  );
}
