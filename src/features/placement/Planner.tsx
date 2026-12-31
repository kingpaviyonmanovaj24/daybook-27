import { Ellipsis, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { plural } from './parts';
import { Form } from '../capture/parts';
import { setLink } from '../focus/timer';
import { useDiary, type Diary } from '../../logic/diary';
import { finishStudy } from '../../logic/actions';
import { studyName, topicsIn } from '../../logic/placement';
import { put, remove, saveSettings, type Draft } from '../../data/store';
import { SUBJECT, SUBJECTS, TRACKS } from '../../data/constants';
import type { StudySession } from '../../data/types';
import { useToday } from '../../lib/clock';
import { clockTime, dayNumber, duration, hours, inWords, inYear, longDate, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { cn } from '../../ui/cn';
import { DateField, PeriodNav } from '../../ui/dates';
import { Bar, Panel } from '../../ui/display';
import { Dot, Field, Input, MaybeSelect, NumberInput, Select, Stepper, Textarea, Tick, TimeInput } from '../../ui/forms';
import { Dialog, Menu } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

type Session = Draft<'placement_study_sessions'>;

export function Planner() {
  const diary = useDiary();
  const [at, setAt] = useState<DateKey>(diary.today);
  const [form, setForm] = useState<{ editing: StudySession | null; date: DateKey } | null>(null);
  const days = weekOf(at, diary.settings.weekStart).filter(inYear);
  const planned = days.reduce((n, d) => n + diary.day(d).study.reduce((m, s) => m + s.planned, 0), 0);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <Panel
        i={1}
        title="Study plan"
        note={planned ? `${duration(planned)} planned this week` : 'Nothing planned this week yet'}
        actions={
          <>
            <PeriodNav span="week" at={at} onGo={setAt} ahead />
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setForm({ editing: null, date: days.includes(diary.today) ? diary.today : days[0]! })}>
              Session
            </Button>
          </>
        }
      >
        <ol className="divide-y">
          {days.map((d) => {
            const day = diary.day(d);
            const list = day.study.slice().sort((a, b) => ((a.start ?? '99') < (b.start ?? '99') ? -1 : 1));
            return (
              <li key={d} className="group flex gap-4 py-2.5">
                <div className={cn('w-12 shrink-0 pt-1 text-center', d < diary.today && 'opacity-60')}>
                  <span className="t-note block">{weekdayName(d, 'short')}</span>
                  <span className={cn('t-figure mx-auto mt-0.5 grid size-8 place-items-center rounded-full', d === diary.today && 'bg-accent text-on-accent')}>{dayNumber(d)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <ul>
                    {list.map((s) => (
                      <SessionRow key={s.id} s={s} diary={diary} onEdit={() => setForm({ editing: s, date: s.date })} />
                    ))}
                  </ul>
                  <button type="button" aria-label={`Plan a session on ${longDate(d)}`} onClick={() => setForm({ editing: null, date: d })} className={cn('t-note flex h-9 items-center gap-1.5 rounded-lg px-2 transition hover:bg-well hover:text-ink', list.length > 0 && 'lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100')}>
                    <Plus size={14} aria-hidden /> {list.length ? 'Another' : d < diary.today ? 'Log a session' : 'Plan a session'}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>
      <Targets diary={diary} at={at} />
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.editing ? 'Edit study session' : 'Plan a study session'} size="md">
        {form && <SessionForm key={form.editing?.id ?? form.date} editing={form.editing} date={form.date} diary={diary} onClose={() => setForm(null)} />}
      </Dialog>
    </div>
  );
}

function SessionRow({ s, diary, onEdit }: { s: StudySession; diary: Diary; onEdit: () => void }) {
  const go = useNavigate();
  const { timeFormat } = diary.settings;
  const subject = SUBJECT[s.subject];
  const name = studyName(s);
  return (
    <li className="flex items-start gap-3 py-1.5">
      <span className="mt-0.5">
        <Tick checked={s.done} tint={subject.tint} label={`${s.done ? 'Reopen' : 'Finish'} ${name}`} onChange={(v) => finishStudy(s, v)} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn('leading-snug', s.done && 'text-ink-2')}>{name}</p>
        <p className="t-note flex flex-wrap items-center gap-x-3">
          {s.start && <span className="font-mono">{clockTime(s.start, timeFormat)}</span>}
          {name !== subject.label && (
            <span className="flex items-center gap-1.5">
              <Dot tint={subject.tint} /> {subject.label}
            </span>
          )}
          <span>{s.actual ? `${duration(s.actual)} of ${duration(s.planned)}` : duration(s.planned)}</span>
        </p>
        {s.notes && <p className="t-label mt-0.5 whitespace-pre-line">{s.notes}</p>}
      </div>
      <Menu
        trigger={<IconButton icon={Ellipsis} label="More for this session" tip={false} />}
        items={[
          !s.done && {
            label: 'Start focusing', icon: Timer,
            onSelect: () => {
              setLink({ type: 'study', id: s.id, label: name });
              go('/focus/timer');
            },
          },
          { label: 'Edit', icon: Pencil, onSelect: onEdit },
          { label: 'Delete', icon: Trash2, danger: true, divider: true, onSelect: () => toastUndo('Session deleted', remove('placement_study_sessions', s.id)) },
        ]}
      />
    </li>
  );
}

/** Two targets for the week, both adjustable. */
export function Targets({ diary, at, i = 2 }: { diary: Diary; at: DateKey; i?: number }) {
  const s = diary.settings;
  const days = weekOf(at, s.weekStart).map((d) => diary.day(d));
  const minutes = days.reduce((n, d) => n + d.studyMinutes, 0);
  const solved = days.reduce((n, d) => n + d.problems.filter((p) => p.status === 'solved').length, 0);
  return (
    <Panel i={i} title="Weekly targets">
      <div className="space-y-6">
        <div>
          <p className="flex items-baseline justify-between gap-3">
            <span>Study time</span>
            <span>
              <span className="t-figure text-[1.2rem]">{hours(minutes)}</span> <span className="t-label">of {hours(s.weeklyStudyTarget)} hours</span>
            </span>
          </p>
          <Bar value={minutes / s.weeklyStudyTarget} label="Study time this week" thick className="mt-2" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="t-note">Aim for</span>
            <Stepper value={s.weeklyStudyTarget} onChange={(weeklyStudyTarget) => saveSettings({ weeklyStudyTarget })} min={60} max={4200} step={60} label="Weekly study target" format={(n) => `${n / 60} h`} />
          </div>
        </div>
        <div className="border-t pt-5">
          <p className="flex items-baseline justify-between gap-3">
            <span>Problems solved</span>
            <span>
              <span className="t-figure text-[1.2rem]">{solved}</span> <span className="t-label">of {s.weeklyProblemTarget}</span>
            </span>
          </p>
          <Bar value={solved / s.weeklyProblemTarget} label="Problems this week" thick className="mt-2" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="t-note">Aim for</span>
            <Stepper value={s.weeklyProblemTarget} onChange={(weeklyProblemTarget) => saveSettings({ weeklyProblemTarget })} min={1} max={100} label="Weekly problem target" />
          </div>
        </div>
        <p className="t-note border-t pt-4">Finished sessions count their planned time, or the time the focus timer measured. {plural(days.filter((d) => d.studyMinutes > 0 || d.problems.length).length, 'day')} of study this week.</p>
      </div>
    </Panel>
  );
}

function SessionForm({ editing, date, diary, onClose }: { editing: StudySession | null; date: DateKey; diary: Diary; onClose: () => void }) {
  const today = useToday();
  const [s, set] = useState<Session>(() => editing ?? { date, start: null, title: '', subject: 'dsa', topicId: null, planned: 60, actual: 0, done: false, notes: '' });
  const change = (c: Partial<Session>) => set((x) => ({ ...x, ...c }));
  const track = TRACKS.find((t) => t.id === s.subject)?.id;
  const topics = track ? topicsIn(diary, track).map((t) => ({ id: t.id, label: t.name })) : [];
  const past = s.date < today;
  const save = () => {
    // a session written down for an earlier day has already happened
    const happened = !editing && past;
    put('placement_study_sessions', { ...s, title: s.title.trim(), ...(happened ? { done: true, actual: s.planned } : {}) });
    toast(editing ? 'Session updated' : happened ? 'Session logged' : `Planned for ${inWords(s.date, today)}`, { kind: 'done' });
    onClose();
  };
  return (
    <Form onSubmit={save} onCancel={onClose} submit={editing ? 'Save changes' : past ? 'Log session' : 'Plan session'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject" group>
          <Select value={s.subject} onChange={(subject) => change({ subject, topicId: null })} options={SUBJECTS} label="Subject" />
        </Field>
        {topics.length > 0 ? (
          <Field label="Topic" group>
            <MaybeSelect value={s.topicId} onChange={(topicId) => change({ topicId })} options={topics} none="Anything" label="Topic" />
          </Field>
        ) : (
          <span className="max-sm:hidden" />
        )}
      </div>
      <Field label="What exactly" optional>
        <Input value={s.title} maxLength={200} onChange={(e) => change({ title: e.target.value })} placeholder="Two sliding window problems" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1.5fr_1.1fr_1fr]">
        <Field label="Day" group>
          <DateField value={s.date} onChange={(d) => d && change({ date: d })} label="Day" />
        </Field>
        <Field label="Starts" optional>
          <TimeInput value={s.start} onChange={(start) => change({ start })} />
        </Field>
        <Field label="For">
          <NumberInput value={s.planned} onChange={(n) => change({ planned: Math.round(n) })} min={5} max={1440} step={5} suffix="min" />
        </Field>
      </div>
      {editing && (
        <Field label="Actually studied" hint="Filled in by the focus timer or by finishing the session. Correct it if it is off.">
          <NumberInput value={s.actual} onChange={(n) => change({ actual: Math.round(n), done: n > 0 ? s.done || n >= s.planned : false })} min={0} max={1440} step={5} suffix="min" className="!w-40" />
        </Field>
      )}
      <Field label="Notes" optional>
        <Textarea value={s.notes} onChange={(e) => change({ notes: e.target.value })} />
      </Field>
    </Form>
  );
}
