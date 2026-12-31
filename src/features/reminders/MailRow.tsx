import { Check, ClipboardCopy, ExternalLink, Mail } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { ADDRESS, connectMail, mailKey, sendNow, stopMail, testMail, useMail } from '../../mail/mailer';
import { mailScript } from '../../mail/script';
import { local } from '../../lib/clock';
import { clockTime } from '../../lib/dates';
import { useSettings } from '../../data/store';
import { Button } from '../../ui/button';
import { Field, Input } from '../../ui/forms';
import { ask, Dialog } from '../../ui/overlay';
import { toast } from '../../ui/toast';

/** Reminders in the person's own Gmail, with Daybook and the computer switched off. */
export function MailRow({ className }: { className?: string }) {
  const { mail, timeFormat } = useSettings();
  const m = useMail();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const on = !!mail?.url;
  const again = async () => {
    setBusy(true);
    try {
      await testMail();
      await sendNow();
      toast('A test email is on its way', { kind: 'done', detail: 'It can take a minute. Look in Spam too, the first time.' });
    } catch (e) {
      toast('The email could not be sent', { kind: 'problem', detail: e instanceof Error ? e.message : undefined, life: 12_000 });
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (!(await ask({ title: 'Stop the emails?', body: 'Reminders will only ring while Daybook is open.', confirm: 'Stop them' }))) return;
    const told = await stopMail();
    toast('Email reminders are off', { kind: told ? 'done' : 'problem', detail: told ? undefined : 'The script could not be reached. Delete the project at script.google.com, or it may go on sending what it already has.', life: told ? 3600 : 15_000 });
  };
  return (
    <div className={className}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_16rem] leading-snug" role="status">
          Reminders in your Gmail
          <span className="t-note mt-0.5 block max-w-[34rem]">
            {!on
              ? 'Comes to your phone even when Daybook is closed and your computer is off. Sent by a small script in your own Google account.'
              : m.state === 'failed'
                ? `${m.error} The reminders sent before still arrive.`
                : m.state === 'sending'
                  ? 'Handing over the coming reminders…'
                  : `On. ${m.at ? `${m.count} coming ${m.count === 1 ? 'reminder' : 'reminders'} handed over at ${clockTime(local(m.at).time, timeFormat)}. ` : ''}Open Daybook at least once in three weeks to keep them coming.`}
          </span>
        </div>
        {on ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Mail} disabled={busy} onClick={() => void again()}>
              {busy ? 'Sending' : 'Send a test'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
              Change
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void stop()}>
              Turn off
            </Button>
          </div>
        ) : (
          <Button icon={Mail} variant="primary" onClick={() => setOpen(true)}>
            Set it up
          </Button>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen} title="Reminders in your Gmail" description="Once, in about five minutes. Do this on a computer." size="lg">
        {open && <Steps onDone={() => setOpen(false)} />}
      </Dialog>
    </div>
  );
}

function Steps({ onDone }: { onDone: () => void }) {
  const { mail } = useSettings();
  const [url, setUrl] = useState(mail?.url ?? '');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    const script = mailScript(mailKey());
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
    } catch {
      // some browsers refuse; then it can be copied by hand
      setText(script);
      requestAnimationFrame(() => box.current?.select());
    }
  };
  const connect = async () => {
    const address = url.trim();
    if (!ADDRESS.test(address)) return setError('That is not the web app address. It begins with https://script.google.com/macros/s/ and ends with /exec.');
    setBusy(true);
    setError(null);
    try {
      await connectMail(address);
      toast('Email reminders are on', { kind: 'done', detail: 'A first email is on its way to your Gmail.', life: 8000 });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <ol className="space-y-6">
      <Step n={1} title="Copy the script">
        <Button icon={copied ? Check : ClipboardCopy} variant={copied ? 'soft' : 'primary'} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy the script'}
        </Button>
        {text && <textarea ref={box} readOnly value={text} aria-label="The script" className="mt-3 h-32 w-full rounded-well bg-well p-3 font-mono text-[0.75rem]" />}
      </Step>
      <Step n={2} title="Put it in your Google account">
        <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer noopener" className="inline-flex h-10 items-center gap-2 rounded-control bg-well px-4 text-[0.92rem] transition hover:bg-well-2">
          Open Google Apps Script <ExternalLink size={15} aria-hidden />
        </a>
        <p className="t-label mt-2.5 leading-relaxed">Sign in with the Gmail that is on your phone. Delete what is in the editor, paste the script, and save it with Ctrl S.</p>
      </Step>
      <Step n={3} title="Switch it on">
        <ul className="t-label list-disc space-y-1.5 pl-5 leading-relaxed">
          <li>Choose <B>Deploy</B>, then <B>New deployment</B>. Beside “Select type”, click the wheel and choose <B>Web app</B>.</li>
          <li>Set “Execute as” to <B>Me</B>, and “Who has access” to <B>Anyone</B>. Then <B>Deploy</B>.</li>
          <li>Choose <B>Authorize access</B> and your account. Google says it has not verified this app, because it is your own script. Choose <B>Advanced</B>, then <B>Go to … (unsafe)</B>, and allow it.</li>
          <li>Copy the <B>Web app URL</B>.</li>
        </ul>
        <p className="t-note mt-2.5 leading-relaxed">“Anyone” lets Daybook reach the script. It answers only to the secret key inside it, so keep the script to yourself. It may send email as you and wake itself up. It cannot read your mail.</p>
      </Step>
      <Step n={4} title="Bring the address here">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void connect();
          }}
        >
          <Field label="Web app URL" error={error}>
            <Input value={url} onChange={(e) => (setUrl(e.target.value), setError(null))} placeholder="https://script.google.com/macros/s/…/exec" spellCheck={false} autoComplete="off" />
          </Field>
          <Button type="submit" variant="primary" className="mt-3" disabled={busy || !url.trim()}>
            {busy ? 'Trying it' : 'Connect and send a test email'}
          </Button>
        </form>
      </Step>
    </ol>
  );
}
const B = ({ children }: { children: ReactNode }) => <strong className="font-medium text-ink">{children}</strong>;
const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li className="flex gap-4">
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-well-2 font-serif text-[1.05rem]">
      {n}
    </span>
    <div className="min-w-0 flex-1">
      <h3 className="mb-2.5 pt-1 font-serif text-[1.1rem] leading-snug font-medium">{title}</h3>
      {children}
    </div>
  </li>
);
