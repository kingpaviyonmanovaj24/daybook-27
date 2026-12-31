import { Archive, ArchiveRestore, FileSpreadsheet, FileText, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Row } from './parts';
import { sinceBackup } from './since';
import { syncWords, useLastSync } from './Devices';
import { eraseAccount } from '../../sync/account';
import { useLocked } from '../journal/lock';
import { Unlock } from '../journal/LockScreen';
import { useSync } from '../../sync/state';
import type { Found } from '../../data/backup';
import { stopMail } from '../../mail/mailer';
import { data, settings, rows, useRows, useSettings } from '../../data/store';
import type { TableName } from '../../data/types';
import { readDiary } from '../../logic/diary';
import { Button } from '../../ui/button';
import { Fact, Facts, Panel } from '../../ui/display';
import { Input, Switch } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';
import { toast } from '../../ui/toast';

const backup = () => import('../../data/backup');
const size = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000)).toLocaleString('en-US')} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);
/** Records a person made, not the settings and the syllabus that every diary starts with. */
const written = () => (Object.entries(data()) as [TableName, Record<string, unknown>][]).reduce((n, [t, r]) => n + (t === 'user_settings' || t === 'placement_topics' || t === 'journal_media' || t === 'reminder_log' || t === 'daily_reports' || t === 'monthly_reviews' ? 0 : Object.keys(r).length), 0);
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });

export async function saveBackup(): Promise<boolean> {
  try {
    const { makeBackup, download, noteBackup } = await backup();
    const { file, name } = await makeBackup();
    download(file, name);
    noteBackup();
    toast('Backup saved', { kind: 'done', detail: `${name}, ${size(file.size)}. Look in your downloads.` });
    return true;
  } catch (e) {
    console.error(e);
    toast('The backup could not be made.', { kind: 'problem', detail: 'Nothing in the diary was changed. Try again, or free some disk space first.' });
    return false;
  }
}
const Small = ({ children }: { children: ReactNode }) => <span className="font-sans text-[1rem] tracking-normal">{children}</span>;
/** Where the diary lives, how much room it takes, and how to carry it somewhere else. */
export function Keep({ i }: { i: number }) {
  const locked = useLocked();
  const sync = useSync();
  const account = sync.status !== 'off';
  const last = useLastSync();
  const [used, setUsed] = useState<number | null>(null);
  const { lastBackup } = useSettings();
  const go = useNavigate();
  const media = useRows('journal_media');
  const [safe, setSafe] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [erasing, setErasing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setSafe);
    void navigator.storage?.estimate?.().then((e) => setUsed(e.usage ?? null));
  }, []);
  const work = async (name: string, job: () => Promise<unknown>) => {
    setBusy(name);
    try {
      await job();
    } finally {
      setBusy(null);
    }
  };
  const choose = async (file: File | undefined) => {
    if (!file) return;
    const { readBackup, BackupError } = await backup();
    try {
      setFound(await readBackup(file));
    } catch (e) {
      if (!(e instanceof BackupError)) console.error(e);
      toast('That file could not be used', { kind: 'problem', detail: e instanceof BackupError ? e.message : 'Nothing in the diary was changed.', life: 9000 });
    }
  };
  const exportAs = (name: string, kind: 'journal' | 'sheets') =>
    work(name, async () => {
      const [{ journalFiles, sheets }, { zip }, { download }] = await Promise.all([import('../../logic/exports'), import('../../lib/zip'), backup()]);
      const file = await zip(kind === 'journal' ? await journalFiles(readDiary()) : sheets(readDiary()));
      download(file, name);
      toast('Export saved', { kind: 'done', detail: `${name}, ${size(file.size)}. Look in your downloads.` });
    });
  return (
    <Panel id="diary" i={i} title="Storage" note={account ? 'Your diary lives in this browser and in your own Google Drive.' : 'Your diary lives in this browser, on this device. Nothing you write is sent anywhere.'}>
      <Facts cols="grid-cols-2 sm:grid-cols-3">
        <Fact label="Records" value={written().toLocaleString('en-US')} detail="kept so far" />
        <Fact label="Photos and attachments" value={media.length} detail={media.length ? size(media.reduce((n, m) => n + m.size, 0)) : 'none yet'} />
        <Fact label="Last backup" value={<Small>{lastBackup ? new Date(lastBackup).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Never'}</Small>} detail={lastBackup ? sinceBackup(lastBackup).replace('The last backup was made ', '').replace('.', '') : 'one a month is a good habit'} />
        <Fact label="On this device" value={used === null ? <Small>Not known</Small> : size(used)} detail="as the browser counts it, with the app" />
        {account && <Fact label="In Google Drive" value={sync.cloud ? size(sync.cloud.bytes) : <Small>Not known yet</Small>} detail={sync.cloud ? `${sync.cloud.photos} ${sync.cloud.photos === 1 ? 'photo' : 'photos'} and ${sync.cloud.files - sync.cloud.photos} data files` : 'counted at the next sync'} />}
        {account && <Fact label="Synchronization" value={<Small>{syncWords(sync).replace(/\.$/, '')}</Small>} detail={last?.replace('Last synchronized: ', '').replace(/\.$/, '') ?? 'not yet'} />}
      </Facts>
      {account && <p className="t-note mt-3">This counts Daybook’s own files, which share your Google storage with Gmail and Photos. Daybook has no permission to see how full that is.</p>}
      {safe !== null && (
        <p className="t-label mt-5 flex gap-3 leading-relaxed">
          <ShieldCheck size={17} strokeWidth={1.7} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <span>
            {safe
              ? 'The browser has agreed to keep the diary even when the device runs low on space. Clearing this site\u2019s data would still remove it.'
              : (account ? 'The browser may clear stored sites when the device runs very low on space. What has reached Google Drive comes back when you sign in again.' : 'The browser may clear stored sites when the device runs very low on space, and clearing this site\u2019s data removes the diary. A backup protects you from both.')}
          </span>
        </p>
      )}
      <div className="mt-5 border-t pt-4">
        {locked ? (
          <div className="max-w-md">
            <p>Open the journal first</p>
            <p className="t-note mt-0.5 mb-3">Backups and exports hold its pages, so they wait behind the same passphrase.</p>
            <Unlock />
          </div>
        ) : (
          <>
            <Row label="Save a backup" about="One zip file with every record and photo. It is not encrypted, so keep it somewhere only you can reach.">
              <Button variant="primary" icon={Archive} disabled={!!busy} onClick={() => void work('backup', saveBackup)}>
                {busy === 'backup' ? 'Gathering' : 'Save a backup'}
              </Button>
            </Row>
            <Row label="Restore a backup" about="Brings a saved diary back, on this device or another one. You see what is in the file before anything changes.">
              <input ref={input} type="file" accept=".zip,application/zip" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void work('read', () => choose(f)); }} />
              <Button icon={ArchiveRestore} disabled={!!busy} onClick={() => input.current?.click()}>
                {busy === 'read' ? 'Reading' : 'Choose a file'}
              </Button>
            </Row>
            <Row label="Export to read elsewhere" about="The journal as plain text with its photos, or your records as spreadsheets.">
              <Button icon={FileText} disabled={!!busy} onClick={() => void exportAs('daybook-2027-journal.zip', 'journal')}>
                Journal
              </Button>
              <Button icon={FileSpreadsheet} disabled={!!busy} onClick={() => void exportAs('daybook-2027-records.zip', 'sheets')}>
                Records
              </Button>
            </Row>
            <Row label="Erase everything" about={account ? 'Removes the whole diary from this device, your Google Drive and your other devices. To clear only this device, sign out and remove the copy here.' : 'Removes the whole diary from this browser and starts again at the first page.'}>
              <Button variant="danger" icon={Trash2} disabled={!!busy} onClick={() => setErasing(true)}>
                Erase
              </Button>
            </Row>
          </>
        )}
      </div>
      {found && <Restore found={found} onClose={() => setFound(null)} onDone={() => (setFound(null), void go('/today'))} />}
      {erasing && <Erase onClose={() => setErasing(false)} />}
    </Panel>
  );
}

function Restore({ found, onClose, onDone }: { found: Found; onClose: () => void; onDone: () => void }) {
  const mine = written();
  const [first, setFirst] = useState(mine > 0);
  const [busy, setBusy] = useState(false);
  const n = (t: TableName) => found.snapshot[t]?.length ?? 0;
  const inside: [number, string, string][] = [
    [n('journal_entries'), 'journal page', 'journal pages'],
    [n('tasks'), 'task', 'tasks'],
    [n('goals'), 'goal', 'goals'],
    [n('habits'), 'habit', 'habits'],
    [n('focus_sessions'), 'focus session', 'focus sessions'],
    [n('memories') + n('vision_board_items'), 'memory or vision card', 'memories and vision cards'],
    [found.files.size, 'photo', 'photos'],
  ];
  const replace = async () => {
    setBusy(true);
    if (first && !(await saveBackup())) return setBusy(false);
    try {
      const { restoreBackup } = await backup();
      await restoreBackup(found);
      toast('Your diary is back', { kind: 'done' });
      onDone();
    } catch (e) {
      console.error(e);
      setBusy(false);
      toast('The backup could not be restored', { kind: 'problem', detail: 'The diary that was here is unchanged.' });
    }
  };
  const name = found.snapshot.user_settings?.[0]?.name;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={name ? `${name}\u2019s diary` : 'A saved diary'}
      description={found.savedAt ? `Saved on ${when(found.savedAt)}` : undefined}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Keep what I have
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void replace()}>
            {busy ? 'Restoring' : 'Restore this diary'}
          </Button>
        </>
      }
    >
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5">
        {inside.filter(([count]) => count > 0).map(([count, one, many]) => (
          <li key={many}>
            <span className="t-figure">{count.toLocaleString('en-US')}</span> <span className="text-ink-2">{count === 1 ? one : many}</span>
          </li>
        ))}
      </ul>
      {inside.every(([count]) => !count) && <p className="text-ink-2">This backup is of an empty diary.</p>}
      {(found.unread > 0 || found.lost > 0) && (
        <p className="mt-4 rounded-well bg-well p-3.5 text-[0.9rem] leading-relaxed">
          {found.unread > 0 && `${found.unread} ${found.unread === 1 ? 'record' : 'records'} could not be understood and will be left out. `}
          {found.lost > 0 && `${found.lost} ${found.lost === 1 ? 'photo is' : 'photos are'} missing from the file.`}
        </p>
      )}
      {mine > 0 && (
        <div className="mt-5 border-t pt-4">
          <p className="leading-relaxed">It takes the place of the diary that is here now, which holds {mine.toLocaleString('en-US')} {mine === 1 ? 'record' : 'records'}.</p>
          <label className="mt-3.5 flex items-center gap-3">
            <Switch checked={first} onChange={setFirst} label="Save a backup of the present diary first" />
            <span>Save a backup of the present diary first</span>
          </label>
        </div>
      )}
    </Dialog>
  );
}

function Erase({ onClose }: { onClose: () => void }) {
  const account = useSync((s) => s.status !== 'off');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const sure = word.trim().toLowerCase() === 'erase';
  const erase = async () => {
    setBusy(true);
    // the mail script must not go on reminding of a diary that is gone
    let after: (() => Promise<void>) | null;
    try {
      // the account first: if Google cannot be reached, nothing is erased anywhere
      after = await eraseAccount();
    } catch (e) {
      setBusy(false);
      toast('Nothing on this device was erased', { kind: 'problem', detail: `${e instanceof Error ? e.message : 'Google Drive could not be reached.'} Try again when you are connected.`, life: 9000 });
      return;
    }
    if (settings().mail) await stopMail();
    const { eraseDiary } = await backup();
    await eraseDiary();
    await after?.();
    // practice marks and small choices kept beside the diary go with it
    for (const key of Object.keys(localStorage)) if (key.startsWith('daybook:')) localStorage.removeItem(key);
    location.hash = '#/today';
    // a fresh start in every sense: nothing half-remembered in memory, such as a running timer
    location.reload();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title="Erase the whole diary?"
      size="sm"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Keep it
          </Button>
          <Button variant="danger" disabled={!sure || busy} onClick={() => void erase()}>
            {busy ? 'Erasing' : 'Erase everything'}
          </Button>
        </>
      }
    >
      <p className="leading-relaxed">
        {written().toLocaleString('en-US')} records and {rows<'journal_media'>(data().journal_media).length} photos will be removed from {account ? 'your Google Drive and every device that uses it' : 'this browser'}. This cannot be undone, and only a backup can bring them back.
      </p>
      <div className="mt-4">
        <Button size="sm" icon={Archive} onClick={() => void saveBackup()}>
          Save a backup first
        </Button>
      </div>
      <label className="mt-6 block">
        <span className="t-label mb-1.5 block">Type the word erase to go on</span>
        <Input value={word} onChange={(e) => setWord(e.target.value)} />
      </label>
    </Dialog>
  );
}
