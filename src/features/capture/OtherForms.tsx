import { isArchived } from '../../logic/habits';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { closeCapture } from './capture';
import { Form, REMIND, TitleInput, type RemindId } from './parts';
import { data, newId, patch, put, remove, rows, build, write, type Draft } from '../../data/store';
import { CATEGORIES, EVENT_KINDS, GOAL_AREAS, HORIZONS, PRIORITIES } from '../../data/constants';
import { HABIT_IDEAS, PLACEMENT_GOAL } from '../../data/ideas';
import { clock, useToday } from '../../lib/clock';
import { FIRST_DAY, LAST_DAY, mediumDate, monthEnd, monthOf, relativeDay, toMinutes, weekdayLabels, weekStartOf, addDays, clampToYear, quarterOf, YEAR, type DateKey } from '../../lib/dates';
import { deleteGoal, deleteHabit } from '../../logic/actions';
import { addToEntry, dailyEntry, writeEntry } from '../../logic/entries';
import type { CalendarEvent, Goal, Habit, Horizon, Reminder } from '../../data/types';
import { useSettings } from '../../data/store';
import { DateField, RepeatField } from '../../ui/dates';
import { Chip, Field, Input, MaybeSelect, Segmented, Select, Stepper, Switch, Textarea, TimeInput } from '../../ui/forms';
import { cn, tinted, tintVar } from '../../ui/cn';
import { Fold } from '../../ui/display';
import { HABIT_ICONS, HabitIcon } from '../../ui/habitIcons';
import { COVER_LIST, CoverArt } from '../../ui/Cover';
import { PhotoButton } from '../../ui/photo';
import { ask } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

/* ---- reminder ---------------------------------------------------------- */

const REMINDER_IDEAS = ['Drink water', 'Revise DSA', 'Complete today\u2019s tasks', 'Take a break', 'Journal before sleeping', 'Prepare for tomorrow'];

export function ReminderForm({ editing, preset }: { editing: Reminder | null; preset: Partial<Reminder> }) {
  const today = useToday();
  const [r, set] = useState<Draft<'reminders'>>(() => editing ?? { title: '', notes: '', date: today, time: '18:00', repeat: null, everyMinutes: null, untilTime: null, priority: 'medium', active: true, ...preset });
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'reminders'>>) => set((s) => ({ ...s, ...c }));
  const windowError = r.everyMinutes && r.untilTime && toMinutes(r.untilTime) <= toMinutes(r.time) ? 'This has to be later than the first reminder.' : null;
  const save = () => {
    setTried(true);
    if (!r.title.trim() || windowError) return;
    put('reminders', { ...r, title: r.title.trim(), active: true });
    closeCapture();
    toast(editing ? 'Reminder updated' : 'Reminder set', { kind: 'done', detail: `${relativeDay(r.date, today)}, while DAYBOOK is open` });
  };
  const drop = async () => {
    if (!editing || !(await ask({ title: 'Delete this reminder?', body: editing.title, confirm: 'Delete', danger: true }))) return;
    const undo = remove('reminders', editing.id);
    closeCapture();
    toastUndo('Reminder deleted', undo);
  };
  return (
    <Form onSubmit={save} submit={editing ? 'Save changes' : 'Set reminder'} onDelete={editing ? drop : undefined}>
      <TitleInput value={r.title} onChange={(title) => change({ title })} label="Reminder" placeholder="What should I remind you about?" error={tried && !r.title.trim() ? 'Write what to remind you about.' : null} />
      {!editing && !r.title && (
        <div className="flex flex-wrap gap-1.5">
          {REMINDER_IDEAS.map((t) => (
            <Chip key={t} onClick={() => change({ title: t })}>
              {t}
            </Chip>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" group>
          <DateField value={r.date} onChange={(d) => d && change({ date: d })} label="Day" />
        </Field>
        <Field label="Time">
          <TimeInput value={r.time} onChange={(time) => time && change({ time })} />
        </Field>
        <Field label="Repeat" group>
          <RepeatField value={r.repeat} start={r.date} onChange={(repeat) => change({ repeat })} />
        </Field>
        <Field label="Priority" group>
          <Select value={r.priority} onChange={(priority) => change({ priority })} options={PRIORITIES} label="Priority" />
        </Field>
      </div>
      <div className="rounded-well bg-well p-4">
        <div className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-[0.92rem]">Repeat within the day</span>
            <span className="t-note">For things like water or breaks.</span>
          </span>
          <Switch checked={r.everyMinutes !== null} onChange={(on) => change(on ? { everyMinutes: 90, untilTime: toMinutes(r.time) < 1260 ? '21:00' : '23:30' } : { everyMinutes: null, untilTime: null })} label="Repeat within the day" />
        </div>
        {r.everyMinutes !== null && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Every" group>
              <Stepper value={r.everyMinutes} min={15} max={480} step={15} onChange={(everyMinutes) => change({ everyMinutes })} label="minutes between reminders" format={(n) => `${n} min`} />
            </Field>
            <Field label="Until" error={windowError}>
              <TimeInput value={r.untilTime} onChange={(untilTime) => untilTime && change({ untilTime })} />
            </Field>
          </div>
        )}
      </div>
      <Field label="Note" optional>
        <Textarea value={r.notes} onChange={(e) => change({ notes: e.target.value })} />
      </Field>
    </Form>
  );
}

/* ---- event ------------------------------------------------------------- */

export function EventForm({ editing, preset }: { editing: CalendarEvent | null; preset: Partial<CalendarEvent> }) {
  const today = useToday();
  const [e, set] = useState<Draft<'calendar_events'>>(
    () => editing ?? { title: '', kind: 'event', category: 'personal', date: today, endDate: null, start: null, end: null, location: '', notes: '', repeat: null, except: [], remind: null, done: false, ...preset },
  );
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'calendar_events'>>) => set((s) => ({ ...s, ...c }));
  const allDay = e.start === null;
  const timeError = !allDay && e.end && toMinutes(e.end) <= toMinutes(e.start!) && !e.endDate ? 'The end has to come after the start.' : null;
  const save = () => {
    setTried(true);
    if (!e.title.trim() || timeError) return;
    put('calendar_events', { ...e, title: e.title.trim(), end: allDay ? null : e.end, endDate: e.endDate && e.endDate > e.date ? e.endDate : null });
    closeCapture();
    toast(editing ? 'Event updated' : 'On the calendar', { kind: 'done', detail: mediumDate(e.date) });
  };
  const drop = async () => {
    if (!editing || !(await ask({ title: 'Delete this event?', body: editing.repeat ? 'All of its repeats go too.' : editing.title, confirm: 'Delete', danger: true }))) return;
    const undo = remove('calendar_events', editing.id);
    closeCapture();
    toastUndo('Event deleted', undo);
  };
  return (
    <Form onSubmit={save} submit={editing ? 'Save changes' : 'Add to calendar'} onDelete={editing ? drop : undefined}>
      <TitleInput value={e.title} onChange={(title) => change({ title })} label="Event" placeholder={e.kind === 'birthday' ? 'Whose birthday?' : e.kind === 'deadline' ? 'What is due?' : 'What is happening?'} error={tried && !e.title.trim() ? 'Give it a name.' : null} />
      <Segmented value={e.kind} onChange={(kind) => change({ kind, ...(kind === 'birthday' ? { start: null, end: null, endDate: null, repeat: null } : {}) })} options={EVENT_KINDS} label="Kind of event" className="w-full" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={e.kind === 'deadline' ? 'Due' : 'Day'} group>
          <DateField value={e.date} onChange={(d) => d && change({ date: d })} label="Day" />
        </Field>
        {e.kind !== 'birthday' && e.kind !== 'deadline' && !e.repeat && (
          <Field label="Last day" optional group>
            <DateField value={e.endDate} min={e.date} clearable quick={false} placeholder="Same day" onChange={(endDate) => change({ endDate })} label="Last day" />
          </Field>
        )}
        {e.kind !== 'birthday' && (
          <>
            <Field label="Starts" hint={allDay ? 'Leave empty for all day.' : undefined}>
              <TimeInput value={e.start} onChange={(start) => change({ start })} />
            </Field>
            <Field label="Ends" optional error={timeError}>
              <TimeInput value={e.end} disabled={allDay} onChange={(end) => change({ end })} />
            </Field>
          </>
        )}
      </div>
      {e.kind !== 'birthday' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" group>
            <Select value={e.category} onChange={(category) => change({ category })} options={CATEGORIES} label="Category" />
          </Field>
          <Field label="Place" optional>
            <Input value={e.location} onChange={(x) => change({ location: x.target.value })} />
          </Field>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {e.kind !== 'birthday' && !e.endDate && (
          <Field label="Repeat" group>
            <RepeatField value={e.repeat} start={e.date} onChange={(repeat) => change({ repeat })} />
          </Field>
        )}
        <Field label="Remind me" group hint={e.remind !== null && allDay ? 'All-day events count from 9:00 AM.' : undefined}>
          <MaybeSelect<RemindId> value={e.remind === null ? null : (String(e.remind) as RemindId)} onChange={(v) => change({ remind: v === null ? null : Number(v) })} options={REMIND} none="No reminder" label="Reminder" />
        </Field>
      </div>
      <Field label="Notes" optional>
        <Textarea value={e.notes} onChange={(x) => change({ notes: x.target.value })} />
      </Field>
    </Form>
  );
}

/* ---- habit ------------------------------------------------------------- */

const COLORS: Habit['color'][] = ['sage', 'blue', 'amber', 'clay', 'rose', 'stone'];

export function HabitForm({ editing, preset }: { editing: Habit | null; preset: Partial<Habit> }) {
  const today = useToday();
  const { weekStart } = useSettings();
  const [h, set] = useState<Draft<'habits'>>(
    () => editing ?? { name: '', icon: 'Sprout', color: 'sage', frequency: { kind: 'daily' }, startDate: today, targetDays: null, remindAt: null, pauses: [], archivedOn: null, notes: '', order: Date.now(), ...preset },
  );
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'habits'>>) => set((s) => ({ ...s, ...c }));
  const kind = h.frequency.kind;
  const labels = weekdayLabels(weekStart, 'narrow');
  const names = weekdayLabels(weekStart, 'long');
  const save = () => {
    setTried(true);
    if (!h.name.trim()) return;
    put('habits', { ...h, name: h.name.trim() });
    closeCapture();
    toast(editing ? 'Habit updated' : 'A new habit begins', { kind: 'done', detail: editing ? undefined : 'Small and often is enough.' });
  };
  const drop = async () => {
    if (!editing || !(await ask({ title: `Delete \u201c${editing.name}\u201d?`, body: 'Its whole history goes with it. To stop without losing the record, archive it instead.', confirm: 'Delete', danger: true }))) return;
    const undo = deleteHabit(editing);
    closeCapture();
    toastUndo('Habit deleted', undo);
  };
  return (
    <Form onSubmit={save} submit={editing ? 'Save changes' : 'Begin habit'} onDelete={editing ? drop : undefined}>
      <div className="flex items-end gap-4" style={tinted(h.color)}>
        <span className="tint tint-ink mb-1 grid size-12 shrink-0 place-items-center rounded-2xl">
          <HabitIcon name={h.icon} size={23} />
        </span>
        <div className="flex-1">
          <TitleInput value={h.name} onChange={(name) => change({ name })} label="Habit" placeholder="What do you want to keep doing?" error={tried && !h.name.trim() ? 'Give the habit a name.' : null} />
        </div>
      </div>
      {!editing && !h.name && (
        <div className="flex flex-wrap gap-1.5">
          {HABIT_IDEAS.map((i) => (
            <Chip key={i.name} onClick={() => change({ name: i.name, icon: i.icon, color: i.color, frequency: i.frequency ?? { kind: 'daily' } })}>
              {i.name}
            </Chip>
          ))}
        </div>
      )}
      <Field label="How often" group>
        <Segmented
          value={kind}
          className="w-full"
          onChange={(k) => change({ frequency: k === 'daily' ? { kind: 'daily' } : k === 'weekdays' ? { kind: 'weekdays', days: [1, 2, 3, 4, 5] } : { kind: 'weekly', times: 3 } })}
          options={[
            { id: 'daily', label: 'Every day' },
            { id: 'weekdays', label: 'Certain days' },
            { id: 'weekly', label: 'Times a week' },
          ]}
          label="How often"
        />
        {h.frequency.kind === 'weekdays' && (
          <div className="mt-3 flex gap-1.5">
            {labels.map((l, i) => {
              const d = (i + weekStart) % 7;
              const days = h.frequency.kind === 'weekdays' ? h.frequency.days : [];
              const on = days.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={names[i]}
                  onClick={() => {
                    const next = on ? days.filter((x) => x !== d) : [...days, d];
                    if (next.length) change({ frequency: { kind: 'weekdays', days: next } });
                  }}
                  className={cn('h-10 flex-1 rounded-control text-[0.88rem] transition', on ? 'bg-accent text-on-accent' : 'bg-well hover:bg-well-2')}
                >
                  {l}
                </button>
              );
            })}
          </div>
        )}
        {h.frequency.kind === 'weekly' && (
          <div className="mt-3 flex items-center gap-3">
            <Stepper value={h.frequency.times} min={1} max={7} onChange={(times) => change({ frequency: { kind: 'weekly', times } })} label="times a week" />
            <span className="t-label">on any days you like</span>
          </div>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starting" group>
          <DateField value={h.startDate} onChange={(d) => d && change({ startDate: d })} label="Start date" />
        </Field>
        <Field label="Remind me at" optional>
          <TimeInput value={h.remindAt} onChange={(remindAt) => change({ remindAt })} />
        </Field>
      </div>
      <Field label="Icon and colour" group>
        <div className="flex flex-wrap gap-1">
          {Object.keys(HABIT_ICONS).map((name) => (
            <button key={name} type="button" aria-label={name} aria-pressed={h.icon === name} onClick={() => change({ icon: name })} className={cn('grid size-9 place-items-center rounded-lg transition', h.icon === name ? 'bg-well-2 text-ink ring-1 ring-accent ring-inset' : 'text-ink-2 hover:bg-well')}>
              <HabitIcon name={name} />
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={h.color === c} onClick={() => change({ color: c })} className="size-8 rounded-full ring-offset-2 ring-offset-solid transition aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: tintVar(c) }} />
          ))}
        </div>
      </Field>
      <Fold summary="A target, and why it matters" open={!!(h.targetDays || h.notes)}>
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[0.92rem]">Aim for a number of days</span>
            <Switch checked={h.targetDays !== null} onChange={(on) => change({ targetDays: on ? 66 : null })} label="Aim for a number of days" />
          </div>
          {h.targetDays !== null && <Stepper value={h.targetDays} min={5} max={365} onChange={(targetDays) => change({ targetDays })} label="target days" format={(n) => `${n} days`} />}
          <Field label="Why this habit" optional>
            <Textarea value={h.notes} onChange={(x) => change({ notes: x.target.value })} placeholder="A reason you will still believe on a hard day" />
          </Field>
        </div>
      </Fold>
    </Form>
  );
}

/* ---- goal --------------------------------------------------------------- */

export function goalEnd(horizon: Horizon, start: DateKey, weekStart: 0 | 1): DateKey {
  if (horizon === 'daily') return start;
  if (horizon === 'weekly') return clampToYear(addDays(weekStartOf(start, weekStart), 6));
  if (horizon === 'monthly') return monthEnd(monthOf(start));
  if (horizon === 'quarterly') return monthEnd(`${YEAR}-${String(quarterOf(start) * 3).padStart(2, '0')}`);
  return LAST_DAY;
}

export function GoalForm({ editing, preset }: { editing: Goal | null; preset: Partial<Goal> }) {
  const today = useToday();
  const go = useNavigate();
  const { weekStart } = useSettings();
  const [g, set] = useState<Draft<'goals'>>(() => {
    if (editing) return editing;
    const horizon = preset.horizon ?? 'yearly';
    const startDate = preset.startDate ?? (horizon === 'yearly' ? FIRST_DAY : today);
    const area = preset.area ?? 'personal';
    return {
      title: '', description: '', area, horizon, startDate, targetDate: goalEnd(horizon, startDate, weekStart), priority: 'medium', status: 'active', completedOn: null, notes: '', habitIds: [],
      cover: GOAL_AREAS.find((a) => a.id === area)!.cover, coverId: null, order: Date.now(), ...preset,
    };
  });
  const [steps, setSteps] = useState<string[]>(['']);
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'goals'>>) => set((s) => ({ ...s, ...c }));
  const habits = rows<'habits'>(data().habits).filter((h) => !isArchived(h, today));
  const dateError = g.targetDate < g.startDate ? 'The target comes before the start.' : null;
  const save = () => {
    setTried(true);
    if (!g.title.trim() || dateError) return;
    const goal = build('goals', { ...g, title: g.title.trim() });
    const milestones = editing ? [] : steps.map((s) => s.trim()).filter(Boolean).map((title, order) => build('goal_milestones', { goalId: goal.id, title, dueDate: null, done: false, completedOn: null, steps: [], order }));
    write([{ table: 'goals', put: [goal] }, { table: 'goal_milestones', put: milestones }]);
    closeCapture();
    toast(editing ? 'Goal updated' : 'A new summit to climb', { kind: editing ? 'done' : 'milestone', action: editing ? undefined : { label: 'Open', run: () => go(`/goals/${goal.id}`) } });
  };
  const drop = async () => {
    if (!editing || !(await ask({ title: `Delete \u201c${editing.title}\u201d?`, body: 'Its milestones go too. Linked tasks and habits stay.', confirm: 'Delete', danger: true }))) return;
    const undo = deleteGoal(editing);
    closeCapture();
    go('/goals');
    toastUndo('Goal deleted', undo);
  };
  const setStepAt = (i: number, v: string) => setSteps((s) => s.map((x, n) => (n === i ? v : x)));
  return (
    <Form onSubmit={save} submit={editing ? 'Save changes' : 'Set goal'} onDelete={editing ? drop : undefined}>
      <TitleInput value={g.title} onChange={(title) => change({ title })} label="Goal" placeholder="Who are you becoming?" error={tried && !g.title.trim() ? 'Give the goal a name.' : null} />
      {!editing && !g.title && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip
            onClick={() => {
              change({ title: PLACEMENT_GOAL.title, area: 'career', horizon: 'yearly', startDate: FIRST_DAY, targetDate: LAST_DAY, priority: 'high', cover: 'ridge' });
              setSteps([...PLACEMENT_GOAL.milestones, '']);
            }}
          >
            {PLACEMENT_GOAL.title}
          </Chip>
          <span className="t-note">fills in six milestones you can change</span>
        </div>
      )}
      <Field label="Kind of goal" group>
        <Segmented value={g.horizon} onChange={(horizon) => change({ horizon, startDate: horizon === 'yearly' && !editing ? FIRST_DAY : g.startDate, targetDate: goalEnd(horizon, horizon === 'yearly' && !editing ? FIRST_DAY : g.startDate, weekStart) })} options={HORIZONS} label="Kind of goal" className="w-full" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Area of life" group>
          <Select value={g.area} onChange={(area) => change({ area, cover: GOAL_AREAS.some((a) => a.cover === g.cover) ? GOAL_AREAS.find((a) => a.id === area)!.cover : g.cover })} options={GOAL_AREAS} label="Area of life" />
        </Field>
        <Field label="Priority" group>
          <Select value={g.priority} onChange={(priority) => change({ priority })} options={PRIORITIES} label="Priority" />
        </Field>
        <Field label="Starts" group>
          <DateField value={g.startDate} onChange={(d) => d && change({ startDate: d })} label="Start date" quick={false} />
        </Field>
        <Field label="Target" group error={dateError}>
          <DateField value={g.targetDate} onChange={(d) => d && change({ targetDate: d })} label="Target date" quick={false} />
        </Field>
      </div>
      <Field label="Why it matters" optional>
        <Textarea value={g.description} onChange={(e) => change({ description: e.target.value })} />
      </Field>
      {!editing && (
        <Field label="Milestones" group hint="Progress is measured by these. Add as many as you need now, or later.">
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="t-figure w-5 text-right text-[0.8rem] text-ink-3">{i + 1}</span>
                <Input
                  value={s}
                  aria-label={`Milestone ${i + 1}`}
                  placeholder={i ? 'Then' : 'The first real step'}
                  onChange={(e) => {
                    setStepAt(i, e.target.value);
                    if (i === steps.length - 1 && e.target.value) setSteps((x) => [...x, '']);
                  }}
                />
                {steps.length > 1 && s && (
                  <button type="button" aria-label={`Remove milestone ${i + 1}`} onClick={() => setSteps((x) => x.filter((_, n) => n !== i))} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-well hover:text-ink">
                    <X size={15} />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </Field>
      )}
      {habits.length > 0 && (
        <Field label="Habits that carry it" optional group>
          <div className="flex flex-wrap gap-1.5">
            {habits.map((h) => (
              <Chip key={h.id} tint={h.color} on={g.habitIds.includes(h.id)} onClick={() => change({ habitIds: g.habitIds.includes(h.id) ? g.habitIds.filter((x) => x !== h.id) : [...g.habitIds, h.id] })}>
                {h.name}
              </Chip>
            ))}
          </div>
        </Field>
      )}
      <Field label="Cover" group>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
          {COVER_LIST.map((c) => (
            <button key={c.id} type="button" aria-label={c.label} aria-pressed={!g.coverId && g.cover === c.id} onClick={() => change({ cover: c.id, coverId: null })} className="aspect-[4/3] overflow-hidden rounded-lg ring-offset-2 ring-offset-solid transition aria-pressed:ring-2 aria-pressed:ring-accent">
              <CoverArt coverId={null} cover={c.id} seed="pick" />
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <PhotoButton onPhoto={(p) => change({ coverId: p.id })} />
          {g.coverId && <CoverArt coverId={g.coverId} cover={g.cover} seed="" className="!h-10 !w-16 rounded-lg" />}
        </div>
      </Field>
    </Form>
  );
}

/* ---- note and journal ----------------------------------------------------- */

export function NoteForm({ preset }: { preset: { date?: DateKey } }) {
  const today = useToday();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const save = () => {
    writeEntry(preset.date ?? today, text, { type: 'note', title: title.trim() });
    closeCapture();
    toast('Note kept in your journal', { kind: 'done' });
  };
  return (
    <Form onSubmit={save} submit="Keep note" disabled={!text.trim() && !title.trim()}>
      <TitleInput value={title} onChange={setTitle} label="Title" placeholder="Title, if it needs one" />
      <Textarea value={text} onChange={(e) => setText(e.target.value)} minRows={6} aria-label="Note" placeholder="Write it down before it slips away" />
    </Form>
  );
}

export function JournalQuick({ preset }: { preset: { date?: DateKey } }) {
  const today = useToday();
  const go = useNavigate();
  const date = preset.date ?? today;
  const existing = dailyEntry(date);
  const [join, setJoin] = useState(true);
  const [text, setText] = useState('');
  const save = () => {
    if (existing && join) addToEntry(existing, text, clock().time);
    else writeEntry(date, text);
    closeCapture();
    toast(existing && join ? 'Added to today\u2019s entry' : 'Written into your journal', { kind: 'done' });
  };
  return (
    <Form
      onSubmit={save}
      submit="Keep it"
      disabled={!text.trim()}
      extra={
        <button
          type="button"
          onClick={() => {
            closeCapture();
            go(existing ? `/journal/${existing.id}` : `/journal/new?date=${date}`);
          }}
          className="h-10 rounded-control px-3 text-[0.9rem] text-ink-2 underline decoration-line underline-offset-4 transition hover:text-ink"
        >
          Open the full page
        </button>
      }
    >
      <Textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} minRows={7} aria-label="Journal entry" placeholder="What just happened, and how did it feel?" className="font-serif text-[1.1rem] leading-loose" />
      {existing && (
        <div className="flex items-center justify-between gap-4 rounded-well bg-well px-4 py-3">
          <span className="text-[0.92rem]">Add to the entry you already wrote{date === today ? ' today' : ''}</span>
          <Switch checked={join} onChange={setJoin} label="Add to the existing entry" />
        </div>
      )}
    </Form>
  );
}

export const archiveHabit = (h: Habit) => patch('habits', h.id, { archivedOn: h.archivedOn ? null : clock().today });
export const stepId = newId;
