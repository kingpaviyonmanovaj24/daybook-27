import { useState } from 'react';
import { Row } from './parts';
import { canLock, closeGate, removeLock, setLock, tryUnlock } from '../journal/lock';
import { useSettings } from '../../data/store';
import { Button } from '../../ui/button';
import { Field, Input } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';
import { toast } from '../../ui/toast';

type Job = 'set' | 'change' | 'remove';
const TITLE: Record<Job, string> = { set: 'Lock the journal', change: 'Change the passphrase', remove: 'Remove the lock' };

/** Setting, changing and removing the journal's lock. */
export function Lock() {
  const { journalLock } = useSettings();
  const [job, setJob] = useState<Job | null>(null);
  return (
    <>
      <Row
        label={journalLock ? 'The journal is locked' : 'Lock the journal'}
        about={
          canLock()
            ? 'Asks for a passphrase before showing any page, and keeps pages out of search and backups until it is open. It stops people who pick up this device. It is not encryption: the words stay readable to someone with the skill to search the browser\u2019s files.'
            : 'This needs a secure address. Open Daybook at localhost or over https to use it.'
        }
      >
        {journalLock ? (
          <>
            <Button
              size="sm"
              onClick={() => {
                closeGate();
                toast('The journal is closed', { kind: 'done' });
              }}
            >
              Close it now
            </Button>
            <Button size="sm" onClick={() => setJob('change')}>
              Change
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setJob('remove')}>
              Remove
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={!canLock()} onClick={() => setJob('set')}>
            Choose a passphrase
          </Button>
        )}
      </Row>
      {job && <Passphrase job={job} onClose={() => setJob(null)} />}
    </>
  );
}

function Passphrase({ job, onClose }: { job: Job; onClose: () => void }) {
  const [old, setOld] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [tried, setTried] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const short = pass.length < 6 ? 'Use at least 6 characters.' : null;
  const differs = again !== pass ? 'These two are not the same.' : null;
  const save = async () => {
    setTried(true);
    if (busy || (job !== 'set' && !old) || (job !== 'remove' && (short || differs))) return;
    setBusy(true);
    if (job !== 'set' && !(await tryUnlock(old))) {
      setWrong(true);
      setBusy(false);
      return;
    }
    if (job === 'remove') removeLock();
    else await setLock(pass);
    toast(job === 'set' ? 'The journal has a lock now' : job === 'change' ? 'Passphrase changed' : 'Lock removed', { kind: 'done', detail: job === 'remove' ? undefined : 'It closes whenever Daybook does.' });
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={TITLE[job]}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={job === 'remove' ? 'danger' : 'primary'} disabled={busy} onClick={() => void save()}>
            {busy ? 'One moment' : TITLE[job]}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {job !== 'set' && (
          <Field label="The passphrase now" error={wrong ? 'That is not the passphrase.' : tried && !old ? 'Enter it to go on.' : null}>
            <Input type="password" autoFocus autoComplete="current-password" value={old} onChange={(e) => (setOld(e.target.value), setWrong(false))} />
          </Field>
        )}
        {job !== 'remove' && (
          <>
            <Field label="New passphrase" error={tried ? short : null} hint="A short sentence is easier to remember than a hard word.">
              <Input type="password" autoFocus={job === 'set'} autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
            </Field>
            <Field label="Once more" error={tried && !short ? differs : null}>
              <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
            </Field>
          </>
        )}
        {/* lets Enter save the form */}
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}
