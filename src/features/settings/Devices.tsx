import { Cloud, CloudAlert, CloudOff, LogOut, MonitorSmartphone, RefreshCw, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { askNewPassword, onRecovery, setPassword, signIn, signOut, signUp, syncNow } from '../../sync/account';
import { cloud, wrongKey } from '../../sync/config';
import { useSync, type SyncStatus } from '../../sync/state';
import { local } from '../../lib/clock';
import { clockTime } from '../../lib/dates';
import { useSettings } from '../../data/store';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Panel } from '../../ui/display';
import { Field, Input, Segmented } from '../../ui/forms';
import { ask, Dialog } from '../../ui/overlay';
import { toast } from '../../ui/toast';

export const SYNC_ICON: Record<Exclude<SyncStatus, 'off'>, LucideIcon> = { synced: Cloud, syncing: RefreshCw, offline: CloudOff, failed: CloudAlert };
export const syncWords = (s: { status: SyncStatus; waiting: number }) =>
  s.status === 'synced' ? 'Synced ✓' : s.status === 'syncing' ? 'Syncing…' : s.status === 'offline' ? `Offline${s.waiting ? `, ${s.waiting} ${s.waiting === 1 ? 'change' : 'changes'} waiting` : ''}` : s.status === 'failed' ? 'Sync failed' : 'Not connected';

/** One diary on every device, through one account. */
export function Devices({ i }: { i: number }) {
  const s = useSync();
  const { timeFormat } = useSettings();
  const Icon = s.status === 'off' ? MonitorSmartphone : SYNC_ICON[s.status];
  const leave = async () => {
    const left = s.waiting ? ` ${s.waiting} ${s.waiting === 1 ? 'change has' : 'changes have'} not reached the account yet and will stay only here.` : '';
    if (await ask({ title: 'Sign out on this device?', body: `The diary stays here, but stops following your other devices.${left}`, confirm: 'Sign out' })) {
      await signOut();
      toast('Signed out', { detail: 'The diary on this device is unchanged.' });
    }
  };
  const again = !!s.error && s.status === 'failed' && s.error.startsWith('You have been signed out');
  return (
    <Panel id="devices" i={i} title="Your devices" note="Sign in with the same account on your laptop and your phone, and both show the same diary.">
      {!cloud ? (
        <div className="rounded-well bg-well px-4 py-4 text-[0.93rem] leading-relaxed">
          <p>Syncing is built in but not switched on: this copy of Daybook does not know which account service to use yet.</p>
          <p className="t-note mt-1.5">Setting it up takes a free Supabase project and about ten minutes. The steps are in docs/SYNC.md. Until then, a backup moves the diary by hand.</p>
        </div>
      ) : wrongKey ? (
        <p role="alert" className="text-danger">
          The key in this build is a secret one and must not be used in a browser. Replace it with the publishable key, and create a new secret key in Supabase.
        </p>
      ) : s.status === 'off' || again ? (
        <>
          {again && (
            <p role="alert" className="mb-4 text-[0.93rem]">
              {s.error}
            </p>
          )}
          <SignIn />
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <span className={cn('grid size-11 place-items-center rounded-full bg-well-2', s.status === 'failed' ? 'text-danger' : 'text-accent')}>
            <Icon size={20} strokeWidth={1.7} className={cn(s.status === 'syncing' && 'animate-spin [animation-duration:1.6s]')} aria-hidden />
          </span>
          <div className="min-w-0 flex-1" role="status">
            <p className="font-medium">{syncWords(s)}</p>
            <p className="t-note">
              {s.email}
              {s.at && `. Last synced at ${clockTime(local(s.at).time, timeFormat)}`}
            </p>
            {s.status === 'failed' && s.error && <p className="t-note mt-1 text-danger">{s.error} Your changes are safe on this device.</p>}
            {s.status === 'offline' && <p className="t-note mt-1">Everything you write is kept here and sent when the connection returns.</p>}
          </div>
          <div className="flex gap-2">
            <Button icon={RefreshCw} disabled={s.status === 'syncing'} onClick={() => void syncNow().catch(() => undefined)}>
              {s.status === 'failed' ? 'Retry' : 'Sync now'}
            </Button>
            <Button variant="ghost" icon={LogOut} onClick={() => void leave()}>
              Sign out
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

const say = (e: unknown) => {
  const m = e instanceof Error ? e.message : '';
  if (/invalid login/i.test(m)) return 'That email and password do not go together.';
  if (/not confirmed/i.test(m)) return 'Confirm your email first. The link is in your inbox.';
  if (/already registered/i.test(m)) return 'There is already an account with this email. Sign in instead.';
  if (/fetch|network/i.test(m)) return 'The account could not be reached. Check your connection.';
  return m || 'That did not work. Try again in a moment.';
};

export function SignIn({ start = 'in', onDone }: { start?: 'in' | 'new'; onDone?: () => void }) {
  const [mode, setMode] = useState<'in' | 'new'>(start);
  const [email, setEmail] = useState('');
  const [password, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSent(null);
    try {
      await job();
    } catch (e) {
      setError(say(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = () =>
    run(async () => {
      if (mode === 'new') {
        if (password.length < 10) throw new Error('Use at least ten characters. A short sentence works well.');
        if (!(await signUp(email.trim(), password))) return setSent('Almost there. Open the link in the email we sent you, then sign in here.');
      } else await signIn(email.trim(), password);
      toast('This device is connected', { kind: 'done', detail: 'Your diary is on its way.' });
      onDone?.();
    });
  return (
    <form
      className="max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Segmented value={mode} onChange={(m) => (setMode(m), setError(null), setSent(null))} label="Account" options={[{ id: 'in', label: 'Sign in' }, { id: 'new', label: 'Create an account' }]} />
      <div className="mt-4 grid gap-3.5">
        <Field label="Email">
          <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" hint={mode === 'new' ? 'At least ten characters.' : undefined}>
          <Input type="password" required autoComplete={mode === 'new' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setWord(e.target.value)} />
        </Field>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[0.9rem] text-danger">
          {error}
        </p>
      )}
      {sent && (
        <p role="status" className="mt-3 text-[0.92rem]">
          {sent}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'One moment' : mode === 'new' ? 'Create account' : 'Sign in'}
        </Button>
        {mode === 'in' && (
          <Button variant="ghost" size="sm" disabled={busy || !email.trim()} onClick={() => void run(async () => (await askNewPassword(email.trim()), setSent('If there is an account with this email, a link to choose a new password is on its way.')))}>
            Forgot the password?
          </Button>
        )}
      </div>
      <p className="t-note mt-4 leading-relaxed">The diary on this device is added to the account, and only that account can read it there. It is stored on the service’s servers, not end-to-end encrypted.</p>
    </form>
  );
}

const useNew = create<{ open: boolean }>()(() => ({ open: false }));
/** For someone who followed the link in a "new password" email. */
export function NewPassword() {
  const open = useNew((s) => s.open);
  const [word, setWord] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => onRecovery(() => useNew.setState({ open: true })), []);
  const save = async () => {
    if (word.length < 10) return setError('Use at least ten characters.');
    try {
      await setPassword(word);
      useNew.setState({ open: false });
      toast('Your new password is set', { kind: 'done' });
    } catch (e) {
      setError(say(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => useNew.setState({ open: o })} title="Choose a new password" size="sm" footer={<Button variant="primary" onClick={() => void save()}>Save it</Button>}>
      <Field label="New password" error={error}>
        <Input type="password" autoComplete="new-password" value={word} onChange={(e) => setWord(e.target.value)} />
      </Field>
    </Dialog>
  );
}
