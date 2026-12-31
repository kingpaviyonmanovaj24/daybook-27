import { Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ExerciseForm } from './forms';
import { useDiary, type Diary } from '../../logic/diary';
import { remove, rows } from '../../data/store';
import { EXERCISE, EXERCISES } from '../../data/constants';
import type { ExerciseLog } from '../../data/types';
import { dayNumber, duration, fullDate, inYear, mediumDate, monthDays, monthOf, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { BarFigure, Shares } from '../../ui/charts';
import { PeriodNav } from '../../ui/dates';
import { Fact, Fold, Panel } from '../../ui/display';
import { toastUndo } from '../../ui/toast';

const SERIES = [{ key: 'minutes', label: 'Moving', tint: 'clay' }];
const km = (n: number) => `${n.toFixed(n % 1 ? 1 : 0)} km`;

export function Movement() {
  const diary = useDiary();
  const s = diary.settings;
  const [editing, setEditing] = useState<ExerciseLog | null>(null);
  const [week, setWeek] = useState<DateKey>(diary.today);
  const [month, setMonth] = useState<DateKey>(diary.today);
  const bars = (days: DateKey[], label: (d: DateKey) => string) => days.map((d) => ({ label: label(d), full: fullDate(d), values: { minutes: d <= diary.today ? diary.day(d).moveMinutes || null : null } }));
  const weekly = useMemo(() => bars(weekOf(week, s.weekStart).filter(inYear), (d) => weekdayName(d, 'short')), [diary, week, s.weekStart]);
  const monthly = useMemo(() => bars(monthDays(monthOf(month)), (d) => String(dayNumber(d))), [diary, month]);
  const logs = useMemo(() => rows<'exercise_logs'>(diary.t.exercise_logs).filter((x) => x.date.startsWith(monthOf(month))), [diary, month]);
  const minutes = logs.reduce((n, x) => n + x.minutes, 0);
  const distance = logs.reduce((n, x) => n + (x.km ?? 0), 0);
  const types = EXERCISES.map((t) => {
    const mine = logs.filter((x) => x.type === t.id);
    const far = mine.reduce((n, x) => n + (x.km ?? 0), 0);
    return { id: t.id, label: t.label, value: mine.reduce((n, x) => n + x.minutes, 0), count: mine.length, far };
  })
    .filter((t) => t.count)
    .sort((a, b) => b.value - a.value);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <Panel
          i={1}
          id="move"
          title={editing ? 'Edit activity' : 'Log an activity'}
          note={editing ? undefined : 'A short walk counts just as much as a long run.'}
          actions={
            editing && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            )
          }
        >
          <ExerciseForm key={editing?.id ?? 'new'} editing={editing} onSaved={() => setEditing(null)} />
        </Panel>
      </div>
      <div className="grid gap-5">
        <Panel i={2}>
          <BarFigure title="The week" explains="Minutes of movement each day." data={weekly} series={SERIES} format={duration} unit="minutes" actions={<PeriodNav span="week" at={week} onGo={setWeek} />} empty="Nothing logged this week yet. Ten minutes is a fine start." />
        </Panel>
        <Panel i={3}>
          <BarFigure title="The month" explains="Minutes of movement each day, and what they were made of." data={monthly} series={SERIES} format={duration} unit="minutes" height={160} actions={<PeriodNav span="month" at={month} onGo={setMonth} />} empty="Nothing logged this month yet." />
          {logs.length > 0 && (
            <div className="mt-5 grid gap-x-10 gap-y-6 border-t pt-5 sm:grid-cols-[auto_1fr]">
              <dl className="grid grid-cols-3 gap-6 sm:grid-cols-1">
                <Fact label="Time" value={duration(minutes)} />
                <Fact label="Active days" value={new Set(logs.map((x) => x.date)).size} />
                <Fact label="Distance" value={distance ? km(distance) : '\u2013'} />
              </dl>
              <Shares label="Time by activity" tint="clay" items={types.map((t) => ({ id: t.id, label: t.label, value: t.value, text: duration(t.value), detail: `${t.count} ${t.count === 1 ? 'time' : 'times'}${t.far ? `, ${km(t.far)}` : ''}` }))} />
            </div>
          )}
        </Panel>
        <Activities
          diary={diary}
          onEdit={(x) => {
            setEditing(x);
            document.getElementById('move')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
        />
      </div>
    </div>
  );
}

function Activities({ diary, onEdit }: { diary: Diary; onEdit: (x: ExerciseLog) => void }) {
  const all = useMemo(() => rows<'exercise_logs'>(diary.t.exercise_logs).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt))), [diary]);
  if (!all.length) return null;
  const line = (x: ExerciseLog) => (
    <li key={x.id} className="flex items-center gap-4 py-2">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="w-28">{mediumDate(x.date)}</span>
          <span>{EXERCISE[x.type].label}</span>
          <span className="t-figure text-[0.92rem] text-ink-2">
            {duration(x.minutes)}
            {x.km ? `, ${km(x.km)}` : ''}
          </span>
        </p>
        {x.notes && <p className="t-note truncate">{x.notes}</p>}
      </div>
      <IconButton icon={Pencil} label={`Edit ${EXERCISE[x.type].label} on ${mediumDate(x.date)}`} onClick={() => onEdit(x)} />
      <IconButton icon={Trash2} label={`Remove ${EXERCISE[x.type].label} on ${mediumDate(x.date)}`} onClick={() => toastUndo('Activity removed', remove('exercise_logs', x.id))} />
    </li>
  );
  return (
    <Panel i={4} title="Every activity so far">
      <ul className="-my-2 divide-y">{all.slice(0, 5).map(line)}</ul>
      {all.length > 5 && (
        <div className="mt-3">
          <Fold summary={`${all.length - 5} earlier`}>
            <ul className="thin-bar max-h-96 divide-y overflow-y-auto">{all.slice(5).map(line)}</ul>
          </Fold>
        </div>
      )}
    </Panel>
  );
}
