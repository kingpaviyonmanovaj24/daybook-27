import { useMemo, type ReactNode } from 'react';
import type { SleepLog } from '../../data/types';
import type { Diary } from '../../logic/diary';
import { clockTime, duration, fromMinutes, fullDate, inYear, minutesBetween, stamp, toMinutes, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { BarFigure } from '../../ui/charts';

export const QUALITY = ['Not rated', 'Restless', 'Light', 'Fair', 'Good', 'Deep and restful'];
/** Minutes from the midnight before waking, so an evening bedtime is a negative number. */
export const nightSpan = (n: SleepLog): [number, number] => [minutesBetween(stamp(n.date, '00:00'), n.bedtime), minutesBetween(stamp(n.date, '00:00'), n.wake)];
const usual = (time: string) => (toMinutes(time) > 720 ? toMinutes(time) - 1440 : toMinutes(time));
export const clockOf = (n: number, format: '12h' | '24h') => clockTime(fromMinutes(((Math.round(n) % 1440) + 1440) % 1440), format);

/** Seven nights as hanging bars, bedtime at the top. */
export function SleepWeek({ diary, at, title, actions, height = 250 }: { diary: Diary; at: DateKey; title: string; actions?: ReactNode; height?: number }) {
  const s = diary.settings;
  const nights = useMemo(() => weekOf(at, s.weekStart).filter(inYear).map((d) => ({ d, log: d <= diary.today ? diary.day(d).sleep : null })), [diary, at, s.weekStart]);
  const byDay = new Map(nights.filter((n) => n.log).map((n) => [fullDate(n.d), n.log!]));
  const data = nights.map(({ d, log }) => ({ label: weekdayName(d, 'short'), full: fullDate(d), values: { night: log ? nightSpan(log) : null } }));
  const lines = [
    { value: usual(s.bedtime), label: `Bedtime ${clockTime(s.bedtime, s.timeFormat)}` },
    { value: usual(s.wakeTime), label: `Wake ${clockTime(s.wakeTime, s.timeFormat)}` },
  ];
  const edges = [...data.flatMap((w) => w.values.night ?? []), ...lines.map((l) => l.value)];
  const low = Math.floor((Math.min(...edges) - 20) / 120) * 120;
  const high = Math.ceil((Math.max(...edges) + 20) / 120) * 120;
  const clock = (n: number) => clockOf(n, s.timeFormat);
  return (
    <BarFigure
      title={title}
      explains="Each bar runs from bedtime to waking. Level bars mean a steady rhythm."
      data={data}
      series={[{ key: 'night', label: 'Asleep', tint: 'blue' }]}
      formatRange={(a, b) => `${clock(a)} to ${clock(b)}`}
      axis={clock}
      reversed
      domain={[low, high]}
      ticks={Array.from({ length: (high - low) / 120 + 1 }, (_, i) => low + i * 120)}
      targets={lines}
      height={height}
      actions={actions}
      empty="No nights logged this week yet."
      extra={(p) => {
        const log = byDay.get(p.full!);
        return log ? (
          <p className="t-note mt-0.5">
            {duration(log.minutes)}
            {log.quality > 0 && `, ${QUALITY[log.quality]!.toLowerCase()}`}
          </p>
        ) : null;
      }}
    />
  );
}
