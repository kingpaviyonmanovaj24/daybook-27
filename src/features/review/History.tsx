import { CalendarHeart } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { ReportLine } from './DayReport';
import type { Diary } from '../../logic/diary';
import { statsOf } from '../../logic/month';
import { rows } from '../../data/store';
import { duration, monthName, monthOf, monthStart, type MonthKey } from '../../lib/dates';
import { step } from '../../ui/cn';
import { Empty, Fold, Panel } from '../../ui/display';

/** Every review Daybook has written, newest first. */
export function ReviewHistory({ diary }: { diary: Diary }) {
  const months = useMemo(() => rows<'monthly_reviews'>(diary.t.monthly_reviews).slice().sort((a, b) => (a.month < b.month ? 1 : -1)), [diary]);
  const days = useMemo(() => {
    const by = new Map<MonthKey, string[]>();
    for (const d of rows<'daily_reports'>(diary.t.daily_reports).map((r) => r.date).sort().reverse()) by.set(monthOf(d), [...(by.get(monthOf(d)) ?? []), d]);
    return [...by];
  }, [diary]);
  if (!months.length && !days.length)
    return (
      <div className="glass rise">
        <Empty icon={CalendarHeart} title="The first one writes itself tonight">
          When a day ends, its review is put together from what you recorded. When a month ends, so is the month’s.
        </Empty>
      </div>
    );
  return (
    <div className="grid gap-5">
      {months.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Months">
          {months.map((m, i) => {
            const s = statsOf(m);
            return (
              <li key={m.id} className="rise" style={step(i)}>
                <Link to={`/review/monthly?date=${monthStart(m.month)}`} className="glass block h-full px-6 py-5 transition hover:brightness-[1.03]">
                  <span className="block font-serif text-[1.5rem] leading-tight font-medium">{monthName(m.month)}</span>
                  <span className="t-note mt-1 block">{m.seen ? `${s.active} of ${s.days} days recorded` : 'Ready to read'}</span>
                  <span className="mt-3 block text-[0.92rem] text-ink-2">
                    {[s.tasks && `${s.tasks.completed} tasks`, s.focus && `${duration(s.focus.minutes)} of focus`, s.personal.pages > 0 && `${s.personal.pages} pages`].filter(Boolean).join(', ') || 'A quiet month'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {days.length > 0 && (
        <Panel title="Day by day" i={3}>
          {days.map(([month, list], i) => (
            <Fold key={month} open={i === 0} summary={`${monthName(month)}, ${list.length} ${list.length === 1 ? 'day' : 'days'}`}>
              <ul className="mb-3 divide-y">
                {list.map((d) => (
                  <li key={d}>
                    <ReportLine diary={diary} date={d} />
                  </li>
                ))}
              </ul>
            </Fold>
          ))}
        </Panel>
      )}
    </div>
  );
}
