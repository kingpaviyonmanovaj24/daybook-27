import { ArrowRight, Check, LockKeyhole } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, useState, type ReactNode } from 'react';
import { Mark } from './Sidebar';
import { HABIT_IDEAS, PLACEMENT_GOAL } from '../data/ideas';
import { build, settings, write } from '../data/store';
import type { Write } from '../data/adapter';
import { clock } from '../lib/clock';
import { FIRST_DAY, LAST_DAY } from '../lib/dates';
import { Button } from '../ui/button';
import { cn, step, toTop } from '../ui/cn';
import { Chip, Input } from '../ui/forms';
import { HabitIcon } from '../ui/habitIcons';
import { GoogleButton } from '../features/settings/Devices';
import { useSync } from '../sync/state';
import { toast } from '../ui/toast';

type Aim = 'placement' | 'own' | 'later';

/** The first evening with the diary: whose it is, a few seeds, and a summit. All of it can be skipped or changed. */
export function Welcome() {
  const [page, setPage] = useState(0);
  const [name, setName] = useState(settings().name);
  const [habits, setHabits] = useState<string[]>([]);
  const [water, setWater] = useState<number | null>(settings().waterTarget);
  const [aim, setAim] = useState<Aim>('placement');
  const [goal, setGoal] = useState('');

  const open = () => {
    const { today } = clock();
    const now = Date.now();
    const writes: Write[] = [{ table: 'user_settings', put: [{ ...settings(), name: name.trim().slice(0, 60), waterTarget: water, onboarded: true, updatedAt: new Date().toISOString() }] }];
    const chosen = HABIT_IDEAS.filter((h) => habits.includes(h.name));
    writes.push({
      table: 'habits',
      put: chosen.map((h, i) =>
        build('habits', { name: h.name, icon: h.icon, color: h.color, frequency: h.frequency ?? { kind: 'daily' }, startDate: today, targetDays: null, remindAt: null, pauses: [], archivedOn: null, notes: '', order: now + i }),
      ),
    });
    const title = aim === 'placement' ? PLACEMENT_GOAL.title : aim === 'own' ? goal.trim() : '';
    if (title) {
      const row = build('goals', {
        title, description: '', area: aim === 'placement' ? 'career' : 'personal', horizon: 'yearly', startDate: FIRST_DAY, targetDate: LAST_DAY, priority: 'high', status: 'active', completedOn: null,
        notes: '', habitIds: [], cover: aim === 'placement' ? 'ridge' : 'dawn', coverId: null, order: now,
      });
      writes.push({ table: 'goals', put: [row] });
      if (aim === 'placement') writes.push({ table: 'goal_milestones', put: PLACEMENT_GOAL.milestones.map((m, order) => build('goal_milestones', { goalId: row.id, title: m, dueDate: null, done: false, completedOn: null, steps: [], order })) });
    }
    write(writes);
    toTop();
  };

  const pages: { title: string; lead: string; body: ReactNode }[] = [
    {
      title: 'Whose diary is this?',
      lead: 'A first name is plenty. You can leave it blank.',
      body: (
        <>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Your name" placeholder="Your name" className="!h-12 font-serif text-[1.2rem]" />
          <p className="t-label mt-5 flex gap-3 leading-relaxed">
            <LockKeyhole size={17} strokeWidth={1.7} className="mt-0.5 shrink-0 text-accent" aria-hidden />
            <span>What you write is kept in this browser, on this device. Nothing is sent anywhere unless you sign in with Google, and then only to your own Google Drive.</span>
          </p>
        </>
      ),
    },
    {
      title: 'A few small habits?',
      lead: 'Choose only what you would do on an ordinary day. Two or three is a good start.',
      body: (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Habits to begin with">
            {HABIT_IDEAS.map((h) => {
              const on = habits.includes(h.name);
              return (
                <button key={h.name} type="button" aria-pressed={on} onClick={() => setHabits((x) => (on ? x.filter((n) => n !== h.name) : [...x, h.name]))} className={cn('inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[0.88rem] transition active:scale-[0.98]', on ? 'border-transparent bg-accent text-on-accent' : 'border-line hover:bg-well')}>
                  {on ? <Check size={16} strokeWidth={2} aria-hidden /> : <HabitIcon name={h.icon} size={16} />}
                  {h.name}
                </button>
              );
            })}
          </div>
          <p className="t-label mt-6 mb-2">Daily water target. Needs differ from person to person, so pick what suits you.</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Daily water target">
            {[1500, 2000, 2500, 3000].map((n) => (
              <Chip key={n} on={water === n} onClick={() => setWater(water === n ? null : n)}>
                <span className="font-mono text-[0.8rem]">{(n / 1000).toFixed(1)} L</span>
              </Chip>
            ))}
            <Chip on={water === null} onClick={() => setWater(null)}>
              No target
            </Chip>
          </div>
        </>
      ),
    },
    {
      title: 'What is at the top of the mountain?',
      lead: 'The climber behind this page moves as your goals and tasks are finished. Nothing else moves them.',
      body: (
        <div className="space-y-2" role="radiogroup" aria-label="A goal for 2027">
          <Choice on={aim === 'placement'} onChoose={() => setAim('placement')} title={PLACEMENT_GOAL.title}>
            {PLACEMENT_GOAL.milestones.join(' \u00b7 ')}
          </Choice>
          <Choice on={aim === 'own'} onChoose={() => setAim('own')} title="A goal of my own">
            {aim === 'own' ? <Input autoFocus value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} aria-label="Your goal" placeholder="By December I will" className="mt-1.5" /> : 'Write it in your own words.'}
          </Choice>
          <Choice on={aim === 'later'} onChoose={() => setAim('later')} title="I will decide later">
            The first pages can wait for you.
          </Choice>
        </div>
      ),
    },
  ];
  const p = pages[page]!;
  const last = page === pages.length - 1;

  return (
    <main className="flex min-h-dvh flex-col justify-between gap-8 px-5 pt-10 pb-6 sm:max-w-[32rem] sm:justify-start sm:px-0 sm:pt-[max(2rem,11vh)] sm:pb-8 sm:pl-[clamp(2rem,6vw,7rem)]">
      <header className="text-sky-ink">
        <p className="rise flex items-center gap-3 font-serif text-[1rem] font-semibold tracking-[0.12em]">
          <Mark size={28} /> DAYBOOK 2027
        </p>
        <h1 className="rise mt-5 font-serif text-[clamp(2.4rem,min(1.2rem+3.4vw,8.2vh),4.1rem)] leading-[1.04] font-medium tracking-[-0.028em] sm:whitespace-nowrap" style={step(1)}>
          A year of becoming.
        </h1>
        <p className="rise mt-3 max-w-[25rem] font-serif text-[1.12rem] leading-relaxed text-sky-ink-2 italic" style={step(2)}>
          Every day is a small step towards the person I want to become.
        </p>
      </header>

      <form
        className="glass rise overflow-hidden p-6 sm:p-7"
        style={step(3)}
        onSubmit={(e) => {
          e.preventDefault();
          if (last) open();
          else setPage(page + 1);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={page} initial={{ opacity: 0, x: 22 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18, transition: { duration: 0.14 } }} transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}>
            <h2 className="font-serif text-[1.5rem] leading-tight font-medium">{p.title}</h2>
            <p className="t-label mt-1.5 mb-5 text-[0.9rem]">{p.lead}</p>
            {p.body}
          </motion.div>
        </AnimatePresence>
        <div className="mt-8 flex items-center gap-3">
          <span className="flex gap-1.5" aria-label={`Step ${page + 1} of ${pages.length}`} role="img">
            {pages.map((_, i) => (
              <span key={i} className={cn('h-1.5 rounded-full transition-all duration-300', i === page ? 'w-6 bg-accent' : 'w-1.5 bg-ink-3/45')} />
            ))}
          </span>
          <span className="flex-1" />
          {page > 0 && (
            <Button variant="ghost" onClick={() => setPage(page - 1)}>
              Back
            </Button>
          )}
          <Button type="submit" variant="primary">
            {last ? 'Open my diary' : 'Continue'} <ArrowRight size={17} strokeWidth={1.75} aria-hidden />
          </Button>
        </div>
      </form>
      {page === 0 && (
        <div className="glass rise grid gap-4 p-5 text-ink sm:p-6" style={step(4)}>
          <ComeIn />
          <BringBack />
          <p className="t-label border-t pt-3 text-[0.9rem]">
            <a href="./about.html" className="underline underline-offset-4">About Daybook</a> <span aria-hidden>·</span> <a href="./privacy.html" className="underline underline-offset-4">Privacy policy</a>
          </p>
        </div>
      )}
    </main>
  );
}

/** On a second device: the diary is already in Google Drive, and opens by itself once it has arrived. */
function ComeIn() {
  const s = useSync();
  if (s.status !== 'off')
    return (
      <p className="text-[0.95rem] leading-relaxed" role="status">
        {s.status === 'failed' ? s.error : s.status === 'offline' ? 'You are offline. Your diary arrives when the connection is back.' : s.heard ? `Signed in as ${s.email}. There is no diary in this Google account yet, so begin a new one here.` : 'Looking for your diary in Google Drive.'}
      </p>
    );
  return (
    <div>
      <p className="mb-3 text-[0.95rem] leading-relaxed">Using Daybook on another device? Sign in, and your diary opens here too.</p>
      <GoogleButton />
    </div>
  );
}

/** For someone who already has a diary on another device or in another browser. */
function BringBack() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const bring = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const { readBackup, restoreBackup, BackupError } = await import('../data/backup');
    try {
      const found = await readBackup(file);
      await restoreBackup(found);
      toast('Your diary is back', { kind: 'done', detail: found.unread || found.lost ? `${found.unread} records and ${found.lost} photos could not be read from the file.` : undefined });
      toTop();
    } catch (e) {
      if (!(e instanceof BackupError)) console.error(e);
      toast('That file could not be used', { kind: 'problem', detail: e instanceof BackupError ? e.message : 'Try the file again, or begin a new diary.', life: 9000 });
      setBusy(false);
    }
  };
  return (
    <p className="t-label text-[0.9rem]">
      <input ref={input} type="file" accept=".zip,application/zip" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void bring(f); }} />
      Already have a diary?{' '}
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-sm text-ink underline decoration-current/50 underline-offset-4 hover:decoration-current">
        {busy ? 'Bringing it back' : 'Restore it from a backup'}
      </button>
    </p>
  );
}

function Choice({ on, onChoose, title, children }: { on: boolean; onChoose: () => void; title: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-well border p-3.5 transition', on ? 'border-accent bg-well' : 'border-line hover:bg-well')}>
      <button type="button" role="radio" aria-checked={on} onClick={onChoose} className="flex w-full items-center gap-3 rounded-md text-left">
        <span className={cn('grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px]', on ? 'border-accent' : 'border-ink-3')}>{on && <span className="size-2 rounded-full bg-accent" />}</span>
        <span className="font-medium">{title}</span>
      </button>
      <div className="t-label mt-1 pl-[30px] leading-relaxed">{children}</div>
    </div>
  );
}
