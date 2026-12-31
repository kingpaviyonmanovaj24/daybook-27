import { Droplet } from 'lucide-react';
import { useState } from 'react';
import { patch, put, rows, useData, useSettings, type Draft } from '../../data/store';
import { EXERCISE, EXERCISES, MOODS } from '../../data/constants';
import { useToday } from '../../lib/clock';
import { duration, relativeDay, sleepSpan, type DateKey } from '../../lib/dates';
import { sipWords } from '../../data/cheers';
import { readDiary } from '../../logic/diary';
import { addWater, clearMood, setMood } from '../../logic/actions';
import { remove } from '../../data/store';
import type { ExerciseLog, Mood, SleepLog } from '../../data/types';
import { cn } from '../../ui/cn';
import { Button } from '../../ui/button';
import { DateField } from '../../ui/dates';
import { Chip, DraftText, Field, NumberInput, Rating, Textarea, TimeInput } from '../../ui/forms';
import { toast, toastUndo } from '../../ui/toast';

export const ml = (n: number) => `${n.toLocaleString('en-US')} ml`;

/** One tap per glass, or any amount. */
export function WaterAdd({ date, onAdded, compact }: { date: DateKey; onAdded?: () => void; compact?: boolean }) {
  const { waterSizes } = useSettings();
  const [amount, setAmount] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const add = (n: number) => {
    const row = addWater(n, date);
    const { water, waterTarget } = readDiary().day(date);
    const left = waterTarget ? waterTarget - water : 0;
    toast(`${ml(n)} added. ${sipWords(waterTarget ? water / waterTarget : 0)}`, { slot: 'sip', detail: left > 0 ? `${ml(left)} to go` : waterTarget ? undefined : 'Set a daily target to see how far you are.', action: { label: 'Undo', run: () => void remove('water_logs', row.id) } });
    onAdded?.();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {waterSizes.map((n) => (
        <Button key={n} size={compact ? 'sm' : 'md'} icon={compact ? undefined : Droplet} onClick={() => add(n)} aria-label={`Add ${n} millilitres`}>
          <span className="font-mono">+{n}</span>
        </Button>
      ))}
      {custom ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (amount) add(amount);
            setCustom(false);
            setAmount(null);
          }}
        >
          <NumberInput value={amount} onChange={setAmount} min={1} max={5000} suffix="ml" label="Amount of water in millilitres" className="w-28" />
          <Button type="submit" variant="primary" size={compact ? 'sm' : 'md'}>
            Add
          </Button>
        </form>
      ) : (
        <Button size={compact ? 'sm' : 'md'} variant="ghost" onClick={() => setCustom(true)}>
          Other
        </Button>
      )}
    </div>
  );
}

const QUALITY = ['Not rated', 'Restless', 'Light', 'Fair', 'Good', 'Deep and restful'] as const;

export function SleepForm({ date: initial, onSaved }: { date?: DateKey; onSaved?: () => void }) {
  const today = useToday();
  const { bedtime, wakeTime } = useSettings();
  const [date, setDate] = useState<DateKey>(initial ?? today);
  const saved = useData((s) => rows<'sleep_logs'>(s.sleep_logs).find((l: SleepLog) => l.date === date));
  return <SleepFields key={`${date}-${saved?.id ?? 'new'}`} date={date} setDate={setDate} saved={saved} usual={[bedtime, wakeTime]} today={today} onSaved={onSaved} />;
}
function SleepFields({ date, setDate, saved, usual, today, onSaved }: { date: DateKey; setDate: (d: DateKey) => void; saved?: SleepLog; usual: [string, string]; today: DateKey; onSaved?: () => void }) {
  const [bed, setBed] = useState(saved?.bedtime.slice(11) ?? usual[0]);
  const [wake, setWake] = useState(saved?.wake.slice(11) ?? usual[1]);
  const [quality, setQuality] = useState(saved?.quality ?? 0);
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const span = sleepSpan(date, bed, wake);
  const long = span.minutes > 960;
  const save = () => {
    put('sleep_logs', { id: `sleep:${date}`, date, bedtime: span.from, wake: span.to, minutes: span.minutes, quality, notes });
    toast(saved ? 'Night updated' : `${duration(span.minutes)} of sleep noted`, { kind: 'done' });
    onSaved?.();
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Field label="Woke up on" group>
        <DateField value={date} max={today} onChange={(d) => d && setDate(d)} label="Morning" quick={false} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Went to bed">
          <TimeInput value={bed} onChange={(v) => v && setBed(v)} />
        </Field>
        <Field label="Woke up">
          <TimeInput value={wake} onChange={(v) => v && setWake(v)} />
        </Field>
      </div>
      <p className="rounded-well bg-well px-4 py-3 text-[0.92rem]">
        <span className="t-figure text-[1.15rem]">{duration(span.minutes)}</span>
        <span className="t-label ml-2">{span.from.slice(0, 10) !== date ? 'from the evening before' : 'all in one day'}</span>
        {long && <span className="mt-1 block text-[0.84rem] text-danger">That is a long night. Check the two times.</span>}
      </p>
      <Field label="How well" group>
        <Rating value={quality} onChange={setQuality} label="Sleep quality" words={QUALITY} clearable />
      </Field>
      <Field label="Notes" optional>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dreams, waking, what helped" />
      </Field>
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary">
          {saved ? 'Update night' : 'Save night'}
        </Button>
        {saved && (
          <Button variant="ghost" onClick={() => toastUndo('Night removed', remove('sleep_logs', saved.id))}>
            Remove
          </Button>
        )}
      </div>
    </form>
  );
}

export function ExerciseForm({ date: initial, editing, onSaved }: { date?: DateKey; editing?: ExerciseLog | null; onSaved?: () => void }) {
  const today = useToday();
  const blank: Draft<'exercise_logs'> = { date: initial ?? today, type: 'walking', minutes: 30, km: null, notes: '' };
  const [x, set] = useState<Draft<'exercise_logs'>>(editing ?? blank);
  const change = (c: Partial<Draft<'exercise_logs'>>) => set((s) => ({ ...s, ...c }));
  const save = () => {
    put('exercise_logs', { ...x, km: EXERCISE[x.type].distance ? x.km || null : null });
    toast(editing ? 'Activity updated' : `${EXERCISE[x.type].label} for ${duration(x.minutes)}`, { kind: 'done' });
    if (!editing) set(blank);
    onSaved?.();
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Activity">
        {EXERCISES.map((t) => (
          <Chip key={t.id} on={x.type === t.id} onClick={() => change({ type: t.id })}>
            {t.label}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Duration">
          <NumberInput value={x.minutes} onChange={(minutes) => change({ minutes: Math.round(minutes) })} min={1} max={1440} suffix="min" />
        </Field>
        {EXERCISE[x.type].distance ? (
          <Field label="Distance" optional>
            <NumberInput value={x.km} onChange={(km) => change({ km })} min={0} max={1000} step={0.1} suffix="km" />
          </Field>
        ) : (
          <span />
        )}
        <Field label="Day" group className="col-span-2">
          <DateField value={x.date} max={today} onChange={(d) => d && change({ date: d })} label="Day" quick={false} />
        </Field>
      </div>
      <Field label="Notes" optional>
        <Textarea value={x.notes} onChange={(e) => change({ notes: e.target.value })} />
      </Field>
      <Button type="submit" variant="primary">
        {editing ? 'Save changes' : 'Save activity'}
      </Button>
    </form>
  );
}

/** A small face per mood: only the mouth and eyes change, drawn in the page's own ink. */
const FACE: Record<Mood, { mouth: string; eyes: 'open' | 'smile' | 'shut' | 'down' }> = {
  amazing: { mouth: 'M7.4 13.4c1.1 3.9 8.1 3.9 9.2 0Z', eyes: 'smile' },
  happy: { mouth: 'M7.8 14c1.8 2.5 6.6 2.5 8.4 0', eyes: 'open' },
  calm: { mouth: 'M8.8 14.6c1.5 1.1 4.9 1.1 6.4 0', eyes: 'shut' },
  neutral: { mouth: 'M8.8 15h6.4', eyes: 'open' },
  tired: { mouth: 'M9.6 15.6c1-.8 3.8-.8 4.8 0', eyes: 'shut' },
  stressed: { mouth: 'M8 15.4l1.6-1.1 1.6 1.1 1.6-1.1 1.6 1.1 1.6-1.1', eyes: 'open' },
  sad: { mouth: 'M8.2 16.4c1.7-2.3 5.9-2.3 7.6 0', eyes: 'down' },
};
export function MoodFace({ mood, size = 24 }: { mood: Mood; size?: number }) {
  const { mouth, eyes } = FACE[mood];
  const eye = { open: 'M8.6 9.4v.9M15.4 9.4v.9', smile: 'M7.4 10.2c.6-1.3 2.1-1.3 2.7 0M13.9 10.2c.6-1.3 2.1-1.3 2.7 0', shut: 'M7.4 9.8c.6.8 2.1.8 2.7 0M13.9 9.8c.6.8 2.1.8 2.7 0', down: 'M7.6 9.2l2 .9M16.4 9.2l-2 .9' }[eyes];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9.6" fill={`var(--mood-${mood})`} fillOpacity="0.3" stroke={`var(--mood-${mood})`} strokeWidth="1.5" />
      <path d={eye} stroke="var(--ink)" strokeWidth="1.6" />
      <path d={mouth} stroke="var(--ink)" strokeWidth="1.5" fill={mood === 'amazing' ? 'var(--ink)' : 'none'} fillOpacity="0.85" />
    </svg>
  );
}

export function MoodPicker({ date, note = true, onPicked, compact }: { date: DateKey; note?: boolean; onPicked?: () => void; compact?: boolean }) {
  const today = useToday();
  const log = useData((s) => s.mood_logs[`mood:${date}`]);
  return (
    <div>
      <div role="radiogroup" aria-label={`Mood, ${relativeDay(date, today)}`} className={cn('grid grid-cols-7', compact ? '-mx-1' : 'gap-1')}>
        {MOODS.map((m) => {
          const on = log?.mood === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={m.label}
              onClick={() => {
                if (on) clearMood(date);
                else {
                  setMood(date, m.id);
                  onPicked?.();
                }
              }}
              className={cn('flex flex-col items-center gap-1.5 rounded-well py-2 transition duration-200 active:scale-95', on ? 'bg-well-2' : log ? 'opacity-50 hover:bg-well hover:opacity-100' : 'hover:bg-well')}
            >
              <MoodFace mood={m.id} size={compact ? 27 : 34} />
              <span className={cn('text-[0.72rem] sm:text-[0.76rem]', on ? 'text-ink' : 'text-ink-2', compact && 'max-sm:text-[0.66rem]')}>{m.label}</span>
            </button>
          );
        })}
      </div>
      {note && log && (
        <DraftText className="mt-3" saved={log.note} onSave={(text) => patch('mood_logs', log.id, { note: text })} placeholder="What shaped it?" aria-label="Note about your mood" />
      )}
    </div>
  );
}
