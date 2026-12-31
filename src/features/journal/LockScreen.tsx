import { LockKeyhole } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { askToRemove, comesOff, keepLock, removeLock, tryUnlock, useLocked } from './lock';
import { useSettings } from '../../data/store';
import { clockTime } from '../../lib/dates';
import { Button } from '../../ui/button';
import { Input } from '../../ui/forms';
import { ask } from '../../ui/overlay';

/** Shows its children only once the journal is open. */
export function Gate({ children }: { children: ReactNode }) {
  if (!useLocked()) return children;
  return (
    <section className="glass rise mx-auto mt-[14vh] max-w-md px-8 py-10 text-center">
      <LockKeyhole size={26} strokeWidth={1.3} className="mx-auto text-accent" aria-hidden />
      <h1 className="mt-4 font-serif text-[1.5rem] font-medium">Your journal is closed</h1>
      <p className="t-label mt-2">Enter your passphrase to open it. It closes again when Daybook does.</p>
      <Unlock autoFocus className="mt-6" />
      <Forgotten />
    </section>
  );
}

export function Unlock({ autoFocus, className }: { autoFocus?: boolean; className?: string }) {
  const [pass, setPass] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'wrong'>('idle');
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!pass || state === 'checking') return;
        setState('checking');
        if (!(await tryUnlock(pass))) {
          setState('wrong');
          setPass('');
        }
      }}
    >
      <div className="flex gap-2">
        <Input type="password" autoFocus={autoFocus} autoComplete="current-password" value={pass} aria-label="Journal passphrase" aria-invalid={state === 'wrong'} onChange={(e) => (setPass(e.target.value), setState('idle'))} />
        <Button type="submit" variant="primary" disabled={!pass || state === 'checking'}>
          {state === 'checking' ? 'Opening' : 'Open'}
        </Button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-[0.84rem] text-danger">
        {state === 'wrong' && 'That is not the passphrase.'}
      </p>
    </form>
  );
}

function Forgotten() {
  const { journalLock, timeFormat } = useSettings();
  const off = comesOff(journalLock);
  const link = 'rounded-sm underline decoration-current/40 underline-offset-4 hover:decoration-current';
  if (!off) {
    return (
      <button
        type="button"
        className={`t-note ${link}`}
        onClick={async () => {
          const yes = await ask({ title: 'Take the lock off tomorrow?', body: 'If the passphrase is gone for good, the lock can come off 24 hours from now. Until then the journal stays closed, and opening it with the passphrase calls this off.', confirm: 'Start the 24 hours' });
          if (yes) askToRemove();
        }}
      >
        I have forgotten it
      </button>
    );
  }
  if (Date.now() >= off.getTime()) {
    return (
      <Button variant="primary" onClick={removeLock}>
        Open without a passphrase
      </Button>
    );
  }
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    <p className="t-note leading-relaxed">
      Someone asked for this lock to come off. That happens {off.getDate() === new Date().getDate() ? 'today' : 'tomorrow'} at {clockTime(`${two(off.getHours())}:${two(off.getMinutes())}`, timeFormat)}.{' '}
      <button type="button" className={link} onClick={keepLock}>
        Keep it locked
      </button>
    </p>
  );
}
