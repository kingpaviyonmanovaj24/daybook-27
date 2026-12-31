import type { ReactNode } from 'react';
import type { Diary } from '../../logic/diary';
import { steadiness, type Period } from '../../logic/insights';
import { MOOD } from '../../data/constants';
import { duration } from '../../lib/dates';
import { MoodFace } from '../health/forms';

export interface Entry {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}
/** Facts set like a statement: what, how much, and what to compare it with. */
export function Ledger({ rows }: { rows: Entry[] }) {
  return (
    <dl className="divide-y">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-0.5 py-2.5">
          <dt className="text-ink-2">{r.label}</dt>
          <dd className="ml-auto text-right">
            <span className="t-figure text-[1.02rem]">{r.value}</span>
            {r.note && <span className="t-note block">{r.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** "12m more than last week", only when there is a last week to compare with. */
function against(now: number, before: number | null, unit: (n: number) => string, last: string): string | undefined {
  if (before === null) return undefined;
  const d = Math.round(now - before);
  return d === 0 ? `the same as ${last}` : `${unit(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than ${last}`;
}
/** Everything worth stating about a week or a month. Lines with nothing recorded are left out. */
export function statement(diary: Diary, p: Period, before: Period | null, last: string): Entry[] {
  const s = diary.settings;
  const b = before?.activeDays ? before : null;
  const rate = (x: Period) => (x.habitsDue ? Math.round((x.habitsDone / x.habitsDue) * 100) : null);
  const mood = p.moods.slice().sort((a, c) => c.days - a.days)[0];
  const rows: (Entry | false | null | undefined)[] = [
    p.tasksPlanned > 0 && { label: 'Tasks finished', value: `${p.tasksDone} of ${p.tasksPlanned}`, note: `${Math.round((p.tasksDone / p.tasksPlanned) * 100)}%${b?.tasksPlanned ? `. ${last.charAt(0).toUpperCase()}${last.slice(1)}: ${Math.round((b.tasksDone / b.tasksPlanned) * 100)}%` : ''}` },
    rate(p) !== null && { label: 'Habit consistency', value: `${rate(p)}%`, note: b && rate(b) !== null ? against(rate(p)!, rate(b), (n) => plural(n, 'point'), last) : `${p.habitsDone} of ${p.habitsDue} kept` },
    p.focusMinutes > 0 && { label: 'Focus', value: duration(Math.round(p.focusMinutes)), note: against(p.focusMinutes, b?.focusMinutes ?? null, duration, last) ?? `on ${plural(p.focusDays, 'day')}` },
    p.water.logged > 0 && { label: 'Water', value: s.waterTarget ? `${p.water.met} of ${plural(p.water.logged, 'day')}` : `${(p.water.average / 1000).toFixed(1)} L a day`, note: s.waterTarget ? `reached your target, ${(p.water.average / 1000).toFixed(1)} L on average` : `on ${plural(p.water.logged, 'logged day')}` },
    p.sleep.nights.length > 0 && { label: 'Sleep', value: `${duration(Math.round(p.sleep.average))} a night`, note: `${plural(p.sleep.nights.length, 'night')} logged${p.sleep.spread === null ? '' : `, ${steadiness(p.sleep.spread).toLowerCase()}`}` },
    p.moveMinutes > 0 && { label: 'Movement', value: duration(p.moveMinutes), note: `on ${plural(p.moveDays, 'day')}` },
    (p.studyMinutes > 0 || p.solved > 0) && { label: 'Placement', value: p.studyMinutes ? `${duration(p.studyMinutes)} studied` : plural(p.solved, 'problem'), note: p.studyMinutes && p.solved ? `${plural(p.solved, 'problem')} solved` : against(p.studyMinutes, b?.studyMinutes ?? null, duration, last) },
    p.entries.length > 0 && { label: 'Journal', value: plural(p.entries.length, 'page'), note: plural(p.words, 'word') },
    mood && {
      label: 'Mood',
      value: (
        <span className="inline-flex items-center gap-2 font-sans tracking-normal">
          <MoodFace mood={mood.mood} size={18} /> {MOOD[mood.mood].label}
        </span>
      ),
      note: `most often, on ${plural(mood.days, 'day')}`,
    },
  ];
  return rows.filter((r): r is Entry => !!r);
}
