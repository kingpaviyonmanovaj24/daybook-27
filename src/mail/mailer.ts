/** Keeps the person's own mail script supplied with the coming reminders, so they are emailed even when Daybook is closed. */
import { create } from 'zustand';
import { clock, momentOf, onTick } from '../lib/clock';
import { isLeader } from '../lib/leader';
import { caughtUp } from '../sync/state';
import { addDays, addMinutes, clockTime, fullDate, LAST_DAY, stamp } from '../lib/dates';
import { data, rows, saveSettings, settings, useData } from '../data/store';
import { readDiary } from '../logic/diary';
import { dueBetween } from '../logic/reminders';

export interface MailItem {
  id: string;
  /** Milliseconds since 1970. */
  at: number;
  title: string;
  body: string;
  when: string;
}
export const useMail = create<{ state: 'idle' | 'sending' | 'sent' | 'failed'; at: number | null; count: number; error: string | null }>()(() => ({ state: 'idle', at: null, count: 0, error: null }));

/** How far ahead reminders are handed over. Opening Daybook once within this time keeps them coming. */
export const AHEAD = 21;
const MOST = 700;
const KEY = 'daybook:mail';
const WAIT = 4000;

/** Every reminder from the start of today on: the same ones that ring in Daybook, without those already dealt with. */
export function schedule(): MailItem[] {
  const { real, stamp: now } = clock();
  const diary = readDiary();
  const { timeFormat } = settings();
  const until = [addDays(real, AHEAD), addDays(LAST_DAY, 1)].sort()[0]!;
  const when = (s: string) => `${clockTime(s.slice(11), timeFormat)}, ${fullDate(s.slice(0, 10))}`;
  const logs = data().reminder_log;
  const list = dueBetween(diary, addMinutes(stamp(real, '00:00'), -1), stamp(until, '00:00'))
    .filter((d) => !['done', 'dismissed', 'snoozed'].includes(logs[d.id]?.status ?? ''))
    .map((d) => ({ id: d.id, due: d.due, title: d.source === 'overdue' ? `Still waiting: ${d.title}` : d.title, body: d.body }));
  // one that was put off comes back as a new one
  for (const l of rows<'reminder_log'>(logs)) if (l.status === 'snoozed' && l.snoozedUntil && l.snoozedUntil > now) list.push({ id: `${l.id}~${l.snoozedUntil}`, due: l.snoozedUntil, title: l.title, body: l.body });
  return list
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
    .slice(0, MOST)
    .map(({ due, ...x }) => ({ ...x, at: momentOf(due), when: when(due) }));
}

export const ADDRESS = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;
interface Answer {
  ok: boolean;
  error?: string;
  count?: number;
  left?: number;
}
const WHY: Record<string, string> = {
  key: 'The script has a different key. Copy it again from Daybook, paste it over the old one, and deploy a new version.',
};
async function tell(to: { url: string; key: string }, message: Record<string, unknown>, keepalive = false): Promise<Answer> {
  let text: string;
  try {
    // plain text, because Google's scripts cannot answer the question a browser asks before sending JSON
    const reply = await fetch(to.url, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...message, key: to.key }), keepalive, signal: keepalive ? undefined : AbortSignal.timeout(45_000) });
    text = await reply.text();
  } catch {
    throw new Error(navigator.onLine ? 'Google did not let Daybook in. In the deployment, “Who has access” has to be “Anyone”.' : 'You are offline.');
  }
  let answer: Answer;
  try {
    answer = JSON.parse(text) as Answer;
  } catch {
    throw new Error('Google asked for permission instead of answering. Open the script, choose Deploy again, and allow it.');
  }
  if (!answer.ok) throw new Error(WHY[answer.error ?? ''] ?? `The script said: ${answer.error ?? 'nothing'}`);
  return answer;
}

/** Checks the address by sending one email, then hands over the reminders. */
export async function connectMail(url: string) {
  const mail = settings().mail;
  if (!mail) throw new Error('Copy the script first.');
  await tell({ url, key: mail.key }, { type: 'test' });
  saveSettings({ mail: { ...mail, url } });
  await deliver(true);
}
export const testMail = async () => void (settings().mail?.url && (await tell(settings().mail!, { type: 'test' })));
/** Returns false when the script could not be told, and has to be deleted by hand. */
export async function stopMail(): Promise<boolean> {
  const mail = settings().mail;
  const told = mail?.url ? await tell(mail, { type: 'stop' }).then(() => true, () => false) : true;
  saveSettings({ mail: null });
  localStorage.removeItem(KEY);
  useMail.setState({ state: 'idle', at: null, count: 0, error: null });
  return told;
}
/** A key nobody can guess, made once and kept until email is turned off. */
export function mailKey(): string {
  const known = settings().mail;
  if (known) return known.key;
  const key = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  saveSettings({ mail: { url: '', key } });
  return key;
}

const short = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}.${h.toString(36)}`;
};
let busy = false;
let again = false;
async function deliver(force = false, leaving = false) {
  const mail = settings().mail;
  if (!mail?.url || (!isLeader() && !force)) return;
  // a device that has been away must not replace the list with an old one
  if (!force && !caughtUp()) return void setTimeout(soon, 5000);
  if (busy) return void (again = true);
  const items = schedule();
  const mark = short(mail.url + JSON.stringify(items));
  if (!force && localStorage.getItem(KEY) === mark) return;
  busy = true;
  useMail.setState({ state: 'sending' });
  try {
    await tell(mail, { type: 'schedule', items }, leaving && JSON.stringify(items).length < 55_000);
    localStorage.setItem(KEY, mark);
    useMail.setState({ state: 'sent', at: Date.now(), count: items.length, error: null });
  } catch (e) {
    useMail.setState({ state: 'failed', error: e instanceof Error ? e.message : 'The script could not be reached.' });
  } finally {
    busy = false;
    if (again) {
      again = false;
      soon();
    }
  }
}
export const sendNow = () => deliver(true);
let timer = 0;
function soon(wait = WAIT) {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = 0;
    void deliver();
  }, wait);
}
export function startMail() {
  useData.subscribe(() => settings().mail?.url && soon());
  // a change made just before leaving still has to go out
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !timer) return;
    clearTimeout(timer);
    timer = 0;
    void deliver(false, true);
  });
  addEventListener('online', () => soon(500));
  // each new day looks one day further, and a failed delivery is tried again
  let day = '';
  let tries = 0;
  onTick(() => {
    const { real, second } = clock();
    if (real !== day) {
      day = real;
      soon();
    } else if (second === 0 && useMail.getState().state === 'failed' && navigator.onLine && ++tries % 3 === 0) soon(0);
  });
}
