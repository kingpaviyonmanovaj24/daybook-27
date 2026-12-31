import { Bell, CloudAlert, Cloudy, MoonStar, Mountain, Plus, Search, Sun, Sunrise, Sunset, Telescope, Timer as TimerIcon, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useClock } from '../lib/clock';
import { PHASE, PHASES } from '../data/constants';
import { saveSettings, retrySave, useData, useSaveState, useSettings } from '../data/store';
import { countdown, leftOf, MODE_LABEL, useTimer } from '../features/focus/timer';
import { openCenter } from '../features/reminders/Center';
import { openCapture } from '../features/capture/capture';
import { openSearch } from '../features/search/search';
import type { Phase } from '../data/types';
import { SYNC_ICON, syncWords, useLastSync } from '../features/settings/Devices';
import { signIn, syncNow } from '../sync/account';
import { useSync } from '../sync/state';
import { Menu, Tip } from '../ui/overlay';
import { cn } from '../ui/cn';

export const PHASE_ICON: Record<Phase, LucideIcon> = { dawn: MoonStar, morning: Sunrise, afternoon: Sun, evening: Sunset, night: Cloudy, midnight: Telescope };

/** Steps aside while reading down a page and returns on the way back up. */
function useAside() {
  const [aside, setAside] = useState(false);
  useEffect(() => {
    let last = 0;
    const read = () => {
      const y = document.body.scrollTop || document.documentElement.scrollTop;
      if (Math.abs(y - last) < 10 && y > 40) return;
      setAside(y > last && y > 110);
      last = y;
    };
    // whichever of the two scrolls, the event is caught on its way down
    addEventListener('scroll', read, { passive: true, capture: true });
    return () => removeEventListener('scroll', read, { capture: true });
  }, []);
  return aside;
}

/** A few quiet controls floating on the sky, the same on every page. */
export function TopBar() {
  const aside = useAside();
  return (
    <>
    <Link to="/today" className="absolute z-10 flex h-[3.75rem] items-center gap-2 font-serif text-[0.95rem] font-semibold tracking-[0.09em] text-sky-ink lg:hidden">
      <Mountain size={20} strokeWidth={1.6} aria-hidden /> DAYBOOK
    </Link>
    <div className="pointer-events-none sticky top-0 z-20 -mb-12 flex h-[3.75rem] items-center justify-end gap-2">
      <div className={cn('glass flex h-11 items-center gap-0.5 rounded-[15px] px-1 transition-transform duration-300 ease-out-soft focus-within:translate-y-0', aside ? 'pointer-events-none -translate-y-[4.4rem]' : 'pointer-events-auto')}>
        <SaveNotice />
        <SyncNotice />
        <RunningTimer />
        <Tip label="Search (Ctrl K)">
          <button type="button" aria-label="Search your diary" onClick={openSearch} className={BTN}>
            <Search size={17} strokeWidth={1.7} />
          </button>
        </Tip>
        <Light />
        <Waiting />
      </div>
    </div>
    </>
  );
}
const BTN = 'relative grid size-9 place-items-center rounded-[11px] text-ink-2 transition hover:bg-well hover:text-ink active:scale-95 data-[state=open]:bg-well-2';

function Waiting() {
  const count = useData((s) => Object.values(s.reminder_log).filter((l) => l.status === 'due' || l.status === 'missed').length);
  return (
    <Tip label="Notifications">
      <button type="button" aria-label={count ? `Notifications, ${count} waiting` : 'Notifications'} onClick={openCenter} className={BTN}>
        <Bell size={17} strokeWidth={1.7} />
        {count > 0 && <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 font-mono text-[0.62rem] text-on-accent">{count > 9 ? '9+' : count}</span>}
      </button>
    </Tip>
  );
}

function Light() {
  const { theme } = useSettings();
  const now = useClock((c) => c.phase);
  const Icon = PHASE_ICON[theme === 'auto' ? now : theme];
  return (
    <Menu
      label="Light"
      trigger={
        <button type="button" aria-label={`Light: ${theme === 'auto' ? `follows the clock, ${PHASE[now].label}` : PHASE[theme].label}`} className={BTN}>
          <Icon size={17} strokeWidth={1.7} />
        </button>
      }
      items={[
        { label: 'Follow the clock', onSelect: () => saveSettings({ theme: 'auto' }), checked: theme === 'auto' },
        ...PHASES.map((p, i) => ({ label: p.label, icon: PHASE_ICON[p.id], onSelect: () => void saveSettings({ theme: p.id }), checked: theme === p.id, divider: i === 0 })),
      ]}
    />
  );
}

/** Present on every page while a session is under way. */
function RunningTimer() {
  const t = useTimer();
  useClock((c) => c.second);
  if (t.status === 'idle') return null;
  return (
    <Tip label={t.link.label ? `${MODE_LABEL[t.mode]}: ${t.link.label}` : MODE_LABEL[t.mode]}>
      <Link to="/focus/timer" className="flex h-9 items-center gap-2 rounded-[11px] bg-accent/14 px-3 text-ink transition hover:bg-accent/22">
        <TimerIcon size={15} strokeWidth={1.8} className="text-accent" aria-hidden />
        <span className={cn('t-figure text-[0.88rem]', t.status === 'paused' && 'opacity-60')}>{countdown(leftOf(t))}</span>
        <span className="sr-only">{t.status === 'paused' ? 'paused' : 'remaining'}</span>
      </Link>
    </Tip>
  );
}

function SaveNotice() {
  const { state, error } = useSaveState();
  if (state !== 'failed') return null;
  return (
    <Tip label={`${error ?? 'Saving failed'} Your changes are still on screen.`}>
      <button type="button" onClick={() => void retrySave()} className="flex h-9 items-center gap-2 rounded-[11px] bg-danger/14 px-3 text-[0.84rem] text-danger">
        <CloudAlert size={16} aria-hidden /> Not saved. Try again
      </button>
    </Tip>
  );
}

/** Whether the other devices know what this one knows. Only there once an account is connected. */
function SyncNotice() {
  const s = useSync();
  const last = useLastSync();
  if (s.status === 'off') return null;
  const Icon = SYNC_ICON[s.status];
  const words = `${syncWords(s)}${last ? ` ${last}` : ''}`;
  if (s.status === 'failed')
    return (
      <Tip label={`${s.error ?? 'Google Drive could not be reached.'} Your changes are safe on this device.`}>
        <button type="button" onClick={() => (s.signedOut ? void signIn().catch(() => undefined) : void syncNow().catch(() => undefined))} className="flex h-9 items-center gap-2 rounded-[11px] bg-danger/14 px-3 text-[0.84rem] text-danger">
          <Icon size={16} aria-hidden /> <span className="max-sm:sr-only">{s.signedOut ? 'Signed out of Google.' : 'Synchronization failed.'}</span> {s.signedOut ? 'Sign in' : 'Retry'}
        </button>
      </Tip>
    );
  return (
    <Tip label={words}>
      <Link to="/settings#devices" aria-label={words} className={BTN}>
        <Icon size={17} strokeWidth={1.7} className={cn(s.status === 'syncing' && 'animate-spin [animation-duration:1.6s]')} />
        {s.waiting > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-accent" />}
      </Link>
    </Tip>
  );
}

export function AddButton() {
  return (
    <Tip label="Add (Q)" side="left">
      <button type="button" aria-label="Add something" onClick={() => openCapture()} className="no-print fixed right-7 bottom-7 z-30 hidden size-14 place-items-center rounded-[19px] bg-accent text-on-accent shadow-[0_18px_34px_-14px_var(--accent),0_4px_10px_-4px_var(--shade)] transition duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 lg:grid">
        <Plus size={25} strokeWidth={1.7} />
      </button>
    </Tip>
  );
}
