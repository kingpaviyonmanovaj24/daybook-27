import { Maximize2, Minimize2, Pause, Play, RotateCcw, SkipForward, SlidersHorizontal, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SessionDial } from './Dial';
import { FocusHistory, FocusNumbers } from './FocusHistory';
import { LinkPicker } from './LinkPicker';
import { countdown, elapsedMinutes, leftOf, MODE_LABEL, pauseTimer, refreshLength, resetTimer, setLink, setMode, startTimer, useTimer, type Mode } from './timer';
import { NotifyRow } from '../reminders/NotifyRow';
import { setRoom, useRoom } from '../../app/room';
import { chime } from '../../lib/alerts';
import { onCheer } from '../../lib/cheer';
import { instant, local, useClock } from '../../lib/clock';
import { clockTime } from '../../lib/dates';
import { saveSettings, settings, useSettings } from '../../data/store';
import type { Settings } from '../../data/types';
import { Button, IconButton } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { Segmented, Stepper, Switch } from '../../ui/forms';
import { ask, Popover } from '../../ui/overlay';

const MODES = (['focus', 'short', 'long'] as const).map((id) => ({ id, label: MODE_LABEL[id] }));
const TINT: Record<Mode, string> = { focus: 'amber', short: 'sage', long: 'blue' };

/** Asks what should happen to minutes already focused before they are put aside. False means carry on. */
async function settle(): Promise<boolean> {
  const t = useTimer.getState();
  const minutes = Math.round(elapsedMinutes());
  if (t.status === 'idle' || t.mode !== 'focus' || minutes < 1) {
    resetTimer(false);
    return true;
  }
  const choice = await ask({ title: `Stop after ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}?`, body: 'They can still count towards today.', confirm: '', cancel: 'Carry on', options: [{ value: 'keep', label: `Keep the ${minutes === 1 ? 'minute' : `${minutes} minutes`}` }, { value: 'drop', label: 'Let them go' }] });
  if (!choice) return false;
  resetTimer(choice === 'keep');
  return true;
}
const toggle = () => (useTimer.getState().status === 'running' ? pauseTimer() : startTimer());

export function FocusTimer() {
  const quiet = useRoom((r) => r.quiet);
  useEffect(() => {
    refreshLength();
    const keys = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, button, a, [contenteditable], [role=dialog], [role=radio]')) return;
      e.preventDefault();
      toggle();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);
  return (
    <>
      <Dial />
      {!quiet && (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] [&>*]:min-w-0">
          <FocusHistory />
          <FocusNumbers />
        </div>
      )}
    </>
  );
}

function Dial() {
  const t = useTimer();
  const s = useSettings();
  const quiet = useRoom((r) => r.quiet);
  useClock((c) => (t.status === 'running' ? c.second : 0));
  const left = leftOf(t);
  const text = countdown(left);
  const running = t.status === 'running';
  const [finished, setFinished] = useState(0);
  useEffect(() => onCheer((c) => c.kind === 'focus' && setFinished((n) => n + 1)), []);
  useEffect(() => {
    document.title = `${t.status === 'idle' ? 'Focus' : `${text} ${MODE_LABEL[t.mode]}`} \u00b7 DAYBOOK 2027`;
  }, [text, t.status, t.mode]);
  const change = async (mode: Mode) => {
    if (mode !== t.mode && (await settle())) setMode(mode);
  };
  const state =
    t.status === 'running'
      ? `Until ${clockTime(local(+instant() + left).time, s.timeFormat)}`
      : t.status === 'paused'
        ? 'Paused'
        : t.mode === 'focus'
          ? 'Ready when you are'
          : t.mode === 'short'
            ? 'Look at something far away'
            : 'Get up, stretch, drink some water';
  const inRound = t.round % s.pomodoro.cycle;

  return (
    <section aria-label={MODE_LABEL[t.mode]} className={cn('glass rise relative overflow-hidden px-5 pt-5 pb-8 sm:px-8', quiet && 'mx-auto mt-[8vh] max-w-[62rem]')} style={step(1)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={t.mode} onChange={(m) => void change(m)} options={MODES} label="Kind of session" />
        <div className="flex items-center gap-1">
          <Lengths />
          <IconButton icon={quiet ? Minimize2 : Maximize2} label={quiet ? 'Bring everything back (Esc)' : 'Only the timer'} onClick={() => setRoom({ quiet: !quiet, alone: !quiet })} />
        </div>
      </div>

      <div className="mt-5">
        <SessionDial
          read={() => {
            const now = useTimer.getState();
            return now.length ? 1 - leftOf(now) / now.length : 0;
          }}
          running={running}
          still={t.status === 'paused'}
          tint={TINT[t.mode]}
          done={finished}
          above={<span className="font-serif text-[clamp(0.95rem,4vw,1.1rem)] text-ink-2 italic">{MODE_LABEL[t.mode]}</span>}
          below={
            <span className="block text-[clamp(0.8rem,3.4vw,0.95rem)] leading-snug text-ink-2" aria-live="polite">
              {state}
            </span>
          }
        >
          <p role="timer" aria-label={`${text} left`} className={cn('t-figure leading-none font-light transition-opacity duration-500', text.length > 5 ? 'text-[clamp(2.4rem,13vw,3.7rem)]' : 'text-[clamp(3.2rem,17.5vw,5.2rem)]', t.status === 'paused' && 'opacity-55')}>
            {text}
          </p>
        </SessionDial>
      </div>

      <div className="mt-7 flex flex-col items-center gap-6">
        {t.mode === 'focus' && <LinkPicker value={t.link} onChange={setLink} />}
        <div className="flex items-center gap-3">
          <IconButton icon={RotateCcw} label="Reset" disabled={t.status === 'idle'} onClick={() => void settle()} />
          <Button variant="primary" size="lg" icon={running ? Pause : Play} onClick={toggle} className="min-w-40">
            {running ? 'Pause' : t.status === 'paused' ? 'Resume' : t.mode === 'focus' ? 'Begin' : 'Start the break'}
          </Button>
          <IconButton icon={SkipForward} label={t.mode === 'focus' ? 'Go to the break' : 'Skip the break'} onClick={() => void change(t.mode === 'focus' ? 'short' : 'focus')} />
        </div>
        <p className="flex items-center gap-2.5 text-[0.86rem] text-ink-3">
          <span className="flex gap-1.5" aria-hidden>
            {Array.from({ length: s.pomodoro.cycle }, (_, i) => (
              <span key={i} className={cn('size-2 rounded-full', i < inRound || (t.mode === 'long' && t.round > 0) ? 'bg-accent' : 'bg-ink/20')} />
            ))}
          </span>
          {t.mode === 'long' && t.round > 0 ? 'A full round. Take the long break.' : `${s.pomodoro.cycle - inRound} more before a long break`}
        </p>
      </div>
      <p className="t-note mt-5 text-center max-lg:hidden">Press Space to start or pause.</p>
    </section>
  );
}

const PRESETS = [
  { label: 'Classic', focus: 25, short: 5, long: 15 },
  { label: 'Longer', focus: 50, short: 10, long: 20 },
  { label: 'Deep work', focus: 90, short: 20, long: 30 },
];
function Lengths() {
  const s = useSettings();
  const running = useTimer((t) => t.status !== 'idle');
  const p = s.pomodoro;
  const change = (c: Partial<Settings['pomodoro']>) => {
    saveSettings({ pomodoro: { ...settings().pomodoro, ...c } });
    refreshLength();
  };
  const row = 'flex items-center justify-between gap-4';
  const minutes = (n: number) => `${n} min`;
  return (
    <Popover
      align="end"
      className="w-[min(22rem,calc(100vw-2rem))] p-5"
      trigger={
        <button type="button" className="flex h-10 items-center gap-2.5 rounded-control px-3 text-[0.9rem] text-ink-2 transition hover:bg-well hover:text-ink data-[state=open]:bg-well">
          <SlidersHorizontal size={16} strokeWidth={1.7} aria-hidden />
          <span className="font-mono text-[0.84rem]">
            {p.focus} / {p.short} / {p.long}
          </span>
          <span className="sr-only">minutes. Change lengths and sounds.</span>
        </button>
      }
    >
      <div className="flex gap-1.5">
        {PRESETS.map((x) => {
          const on = x.focus === p.focus && x.short === p.short && x.long === p.long;
          return (
            <button key={x.label} type="button" aria-pressed={on} onClick={() => change({ focus: x.focus, short: x.short, long: x.long })} className={cn('flex-1 rounded-xl px-2 py-2.5 text-center transition', on ? 'bg-accent/16 text-accent' : 'bg-well hover:bg-well-2')}>
              <span className="block text-[0.84rem]">{x.label}</span>
              <span className="block font-mono text-[0.78rem] opacity-80">
                {x.focus} / {x.short}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 space-y-2.5 text-[0.92rem]">
        <div className={row}>
          Focus <Stepper value={p.focus} min={5} max={180} step={5} format={minutes} label="Focus length" onChange={(focus) => change({ focus })} />
        </div>
        <div className={row}>
          Short break <Stepper value={p.short} min={1} max={60} format={minutes} label="Short break length" onChange={(short) => change({ short })} />
        </div>
        <div className={row}>
          Long break <Stepper value={p.long} min={5} max={90} step={5} format={minutes} label="Long break length" onChange={(long) => change({ long })} />
        </div>
        <div className={row}>
          Sessions in a round <Stepper value={p.cycle} min={2} max={8} label="Sessions before a long break" onChange={(cycle) => change({ cycle })} />
        </div>
      </div>
      <div className="mt-4 space-y-3 border-t pt-4 text-[0.92rem]">
        <div className={row}>
          Start the next part by itself <Switch checked={p.autoBreak} onChange={(autoBreak) => change({ autoBreak })} label="Start the next part by itself" />
        </div>
        <div className={row}>
          <span className="flex items-center gap-2">
            Sound at the end
            {s.sounds && (
              <button type="button" aria-label="Hear it" onClick={() => chime('done')} className="grid size-7 place-items-center rounded-lg text-ink-3 transition hover:bg-well hover:text-ink">
                <Volume2 size={15} />
              </button>
            )}
          </span>
          <Switch checked={s.sounds} onChange={(sounds) => saveSettings({ sounds })} label="Sound at the end" />
        </div>
        <NotifyRow />
      </div>
      {running && <p className="t-note mt-4 border-t pt-3">New lengths apply from the next session.</p>}
    </Popover>
  );
}
