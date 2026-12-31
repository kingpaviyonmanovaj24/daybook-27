import { Check, Cloud, CloudAlert, CloudOff, CloudUpload, LogOut, RefreshCw, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { signIn, signOut, syncNow } from '../../sync/account';
import { NotSetUp } from '../../sync/session';
import { useSync, type SyncStatus } from '../../sync/state';
import { useSettings } from '../../data/store';
import { local } from '../../lib/clock';
import { clockTime, fullDate } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Panel } from '../../ui/display';
import { Switch } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';

export const SYNC_ICON: Record<Exclude<SyncStatus, 'off'>, LucideIcon> = { synced: Cloud, saving: CloudUpload, syncing: RefreshCw, offline: CloudOff, failed: CloudAlert };
const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;
export const syncWords = (s: { status: SyncStatus; waiting: number }) =>
  s.status === 'synced' ? 'Saved to Google Drive.' : s.status === 'saving' ? 'Saving...' : s.status === 'syncing' ? 'Synchronizing...' : s.status === 'offline' ? `Offline.${s.waiting ? ` ${changes(s.waiting)} waiting.` : ''}` : s.status === 'failed' ? 'Synchronization failed.' : 'Not connected';

/** When this device and Google Drive last agreed, said in the clock style someone chose. */
export function useLastSync(): string | null {
  const at = useSync((s) => s.at);
  const { timeFormat } = useSettings();
  if (!at) return null;
  const { key, time } = local(at);
  return `Last synchronized: ${key === local(Date.now()).key ? 'today' : fullDate(key)}, ${clockTime(time, timeFormat)}.`;
}

/** One diary on every device, kept in the person's own Google Drive. */
export function Devices({ i }: { i: number }) {
  const s = useSync();
  const last = useLastSync();
  const [leaving, setLeaving] = useState(false);
  if (s.status === 'off')
    return (
      <Panel id="devices" i={i} title="Google Drive" note="Sign in with the same Google account on your laptop and your phone, and both show the same diary.">
        {s.error && (
          <p role="alert" className="mb-4 text-[0.93rem] text-danger">
            {s.error}
          </p>
        )}
        <GoogleButton />
        <ul className="t-label mt-5 grid gap-2 leading-relaxed">
          {['Everything already here is added to your Drive, then read back to check it. Nothing on this device is deleted.', 'Daybook gets one hidden folder of its own. It cannot see any other file in your Drive.', 'Your diary goes straight from this browser to Google. It is private to your account, though not encrypted beyond what Google does.'].map((x) => (
            <li key={x} className="flex gap-3">
              <Check size={16} strokeWidth={1.9} className="mt-1 shrink-0 text-accent" aria-hidden />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </Panel>
    );
  const Icon = SYNC_ICON[s.status];
  return (
    <Panel id="devices" i={i} title="Google Drive" note="Your diary is saved here first, then to your Drive. Changes from your other devices are looked for every 20 seconds while Daybook is open in front of you.">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-full bg-well-2', s.status === 'failed' ? 'text-danger' : 'text-accent')}>
          <Icon size={20} strokeWidth={1.7} className={cn(s.status === 'syncing' && 'animate-spin [animation-duration:1.6s]')} aria-hidden />
        </span>
        <div className="min-w-48 flex-1">
          <p className="font-medium" role="status">
            {syncWords(s)}
          </p>
          <p className="t-note">{last ?? 'Not synchronized yet.'}</p>
          {s.email && <p className="t-note break-all">Signed in as {s.name && s.name !== s.email ? `${s.name}, ` : ''}{s.email}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!s.signedOut && (
            <Button icon={RefreshCw} disabled={s.status === 'syncing' || s.status === 'saving'} onClick={() => void syncNow().catch(() => undefined)}>
              {s.status === 'failed' ? 'Try again' : 'Sync now'}
            </Button>
          )}
          <Button variant="ghost" icon={LogOut} onClick={() => setLeaving(true)}>
            Sign out
          </Button>
        </div>
      </div>
      {s.status === 'failed' && s.error && (
        <p role="alert" className="mt-4 text-[0.92rem] leading-relaxed text-danger">
          {s.error} Your changes are safe on this device.
        </p>
      )}
      {s.signedOut && (
        <div className="mt-4">
          <GoogleButton />
        </div>
      )}
      {s.status === 'offline' && <p className="t-note mt-4">Everything you write is kept on this device and sent when the connection returns.</p>}
      {s.verified && s.status !== 'failed' && (
        <p className="t-label mt-5 flex gap-3 leading-relaxed">
          <Check size={16} strokeWidth={1.9} className="mt-1 shrink-0 text-accent" aria-hidden />
          <span>{s.verified.records ? `${s.verified.records.toLocaleString('en-US')} records from this device were read back from Google Drive and matched, on ${fullDate(local(Date.parse(s.verified.at)).key)}.` : 'This device got its diary from Google Drive.'}</span>
        </p>
      )}
      {leaving && <Leave waiting={s.waiting} email={s.email} onClose={() => setLeaving(false)} />}
    </Panel>
  );
}

function Leave({ waiting, email, onClose }: { waiting: number; email: string | null; onClose: () => void }) {
  const [clear, setClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    await signOut(clear);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title="Sign out on this device?"
      size="sm"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Stay signed in
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void go()}>
            {busy ? 'Signing out' : 'Sign out'}
          </Button>
        </>
      }
    >
      <p className="leading-relaxed">This diary closes and Daybook opens at its first page, so that the next person does not see yours. Sign in again{email ? ` as ${email}` : ''} and it is back.</p>
      {waiting > 0 ? (
        <p className="mt-4 rounded-well bg-well p-3.5 text-[0.92rem] leading-relaxed">
          {changes(waiting)} {waiting === 1 ? 'has' : 'have'} not reached Google Drive yet. {waiting === 1 ? 'It stays' : 'They stay'} on this device and {waiting === 1 ? 'is' : 'are'} sent the next time you sign in here.
        </p>
      ) : (
        <label className="mt-5 flex items-start gap-3">
          <Switch checked={clear} onChange={setClear} label="Also remove the copy on this device" />
          <span className="leading-relaxed">
            Also remove the copy on this device
            <span className="t-note block">For a shared computer. Otherwise a hidden, unencrypted copy stays in this browser.</span>
          </span>
        </label>
      )}
    </Dialog>
  );
}

/** Google's own mark, as its rules for sign-in buttons ask. */
const Mark = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export function GoogleButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; setup: boolean } | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn();
      // the page is about to be left for Google's; it stays "busy" until then
    } catch (e) {
      setBusy(false);
      setError({ setup: e instanceof NotSetUp, text: !navigator.onLine ? 'You are offline. Signing in needs a connection.' : e instanceof Error ? e.message : 'That did not work. Try again in a moment.' });
    }
  };
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void go()} className="inline-flex h-11 items-center gap-3 rounded-control border border-[#747775] bg-white px-4 text-[0.95rem] font-medium text-[#1f1f1f] transition hover:bg-[#f2f5fa] active:scale-[0.98] disabled:opacity-70">
        <Mark /> {busy ? 'Opening Google' : 'Sign in with Google'}
      </button>
      {error && (
        <div role="alert" className="mt-3 max-w-prose rounded-well bg-paper/90 p-3.5 text-[0.92rem] leading-relaxed text-ink">
          <p>{error.text}</p>
          {error.setup && <p className="t-note mt-1">It needs a free Google Cloud key first, which takes about fifteen minutes, once. The steps are in docs/GOOGLE-DRIVE.md.</p>}
        </div>
      )}
    </div>
  );
}
