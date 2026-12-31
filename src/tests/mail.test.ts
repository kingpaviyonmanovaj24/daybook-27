import { beforeEach, describe, expect, it, vi } from 'vitest';
import { add, blankDiary, diaryOn, setToday, task } from './helpers';
import { saveSettings, settings } from '../data/store';
import { momentOf, setZone } from '../lib/clock';
import { setTaskDone } from '../logic/actions';
import { ADDRESS, schedule } from '../mail/mailer';
import { mailScript } from '../mail/script';

/** Google's services, as far as the script uses them, with their limits. */
function google(key: string) {
  const store = new Map<string, string>();
  const mails: { to: string; subject: string; body: string; htmlBody: string }[] = [];
  let triggers: string[] = [];
  let now = 0;
  const g = { quota: 100 };
  const properties = {
    getProperty: (k: string) => store.get(k) ?? null,
    getProperties: () => Object.fromEntries(store),
    setProperties: (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => { if (new TextEncoder().encode(v).length > 9 * 1024) throw new Error('Argument too large: value'); store.set(k, v); }),
    deleteProperty: (k: string) => store.delete(k),
    deleteAllProperties: () => store.clear(),
  };
  const services = {
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => properties },
    MailApp: { getRemainingDailyQuota: () => g.quota, sendEmail: (m: (typeof mails)[number]) => (g.quota--, mails.push(m)) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.test' }) },
    ScriptApp: { getProjectTriggers: () => triggers.map((t) => ({ getHandlerFunction: () => t })), newTrigger: (t: string) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push(t) }) }) }), deleteTrigger: () => (triggers = []) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t: string) => ({ setMimeType: () => t }) },
    Date: Object.assign(function () {}, { now: () => now }),
  };
  const run = new Function(...Object.keys(services), `${mailScript(key)}; return { doPost, wake };`)(...Object.values(services)) as { doPost(e: unknown): string; wake(): void };
  return {
    g, mails, store,
    triggers: () => triggers,
    post: (m: object) => JSON.parse(run.doPost({ postData: { contents: JSON.stringify(m) } })) as { ok: boolean; error?: string; count?: number },
    /** Lives through a stretch of time, waking every five minutes. */
    pass(from: number, to: number) {
      for (now = from; now <= to; now += 300_000) if (triggers.length) run.wake();
    },
    at: (t: number) => (now = t),
  };
}
const min = 60_000;
const item = (id: string, at: number, title = id) => ({ id, at, title, body: 'Body', when: '6:00 PM' });

describe('the mail script', () => {
  const T0 = Date.UTC(2027, 0, 5, 6);
  it('answers only to its key', () => {
    const s = google('k');
    expect(s.post({ key: 'other', type: 'test' })).toEqual({ ok: false, error: 'key' });
    expect(s.mails).toHaveLength(0);
    expect(s.post({ key: 'k', type: 'test' }).ok).toBe(true);
    expect(s.mails[0]!.to).toBe('me@example.test');
  });
  it('emails each reminder once, on time, with Daybook closed', () => {
    const s = google('k');
    s.at(T0);
    s.post({ key: 'k', type: 'schedule', items: [item('a', T0 + 62 * min, 'Revise <graphs>'), item('b', T0 + 62 * min), item('c', T0 + 300 * min), item('past', T0 - 30 * min)] });
    s.post({ key: 'k', type: 'schedule', items: [item('a', T0 + 62 * min, 'Revise <graphs>'), item('b', T0 + 62 * min), item('c', T0 + 300 * min)] });
    expect(s.triggers()).toEqual(['wake']);
    s.pass(T0, T0 + 55 * min);
    expect(s.mails).toHaveLength(0);
    s.pass(T0 + 60 * min, T0 + 400 * min);
    expect(s.mails.map((m) => m.subject)).toEqual(['\u23F0 2 reminders: Revise <graphs>, b', '\u23F0 c']);
    expect(s.mails[0]!.htmlBody).toContain('Revise &lt;graphs&gt;');
  });
  it('forgets what was finished or moved, and does not repeat what it sent', () => {
    const s = google('k');
    s.at(T0);
    s.post({ key: 'k', type: 'schedule', items: [item('a', T0 + 10 * min), item('b', T0 + 60 * min)] });
    s.pass(T0, T0 + 20 * min);
    s.post({ key: 'k', type: 'schedule', items: [item('a', T0 + 10 * min)] });
    s.pass(T0 + 25 * min, T0 + 200 * min);
    expect(s.mails).toHaveLength(1);
  });
  it('holds three full weeks within Google\u2019s limits, in any language', () => {
    const s = google('k');
    s.at(T0);
    const items = Array.from({ length: 700 }, (_, i) => item(`task:0b9f1c2e-1111-4a5b-9c3d-${i}:2027-01-05T10:00`, T0 + i * 40 * min, '\u0BA8\u0BBF\u0BA9\u0BC8\u0BB5\u0BC2\u0B9F\u0BCD\u0B9F\u0BB2\u0BCD \u{1F4DA} Revise'));
    expect(s.post({ key: 'k', type: 'schedule', items })).toMatchObject({ ok: true, count: 700 });
    expect([...s.store.values()].reduce((n, v) => n + v.length, 0)).toBeLessThan(500_000);
    s.pass(T0, T0 + 30 * min);
    expect(s.mails[0]!.subject).toContain('\u{1F4DA}');
    s.post({ key: 'k', type: 'schedule', items: [item('x', T0 + 90 * min)] });
    expect([...s.store.keys()].filter((k) => k.startsWith('list.'))).toHaveLength(1);
  });
  it('waits when the day\u2019s emails are used up, and stops when told', () => {
    const s = google('k');
    s.at(T0);
    s.post({ key: 'k', type: 'schedule', items: [item('a', T0 + 10 * min)] });
    s.g.quota = 0;
    s.pass(T0, T0 + 30 * min);
    expect(s.mails).toHaveLength(0);
    s.g.quota = 5;
    s.pass(T0 + 35 * min, T0 + 40 * min);
    expect(s.mails).toHaveLength(1);
    s.post({ key: 'k', type: 'stop' });
    expect([s.triggers(), s.store.size]).toEqual([[], 0]);
  });
});

describe('what is handed over', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    blankDiary();
    setToday('2027-01-10', '10:00');
    setZone('Asia/Kolkata');
    setToday('2027-01-10', '10:00');
  });
  it('is every reminder that would ring, at the right moment, and none that is dealt with', () => {
    saveSettings({ nudges: { ...settings().nudges, water: { on: true, every: 120, from: '09:00', to: '11:00' }, journal: { on: true, time: '21:30' } } });
    task('2027-01-10', { title: 'Revise', start: '18:00' });
    add('reminders', { title: 'Call home', notes: '', date: '2027-01-12', time: '19:00', repeat: null, everyMinutes: null, untilTime: null, priority: 'medium', active: true });
    const list = schedule();
    const of = (t: string) => list.filter((x) => x.title === t);
    expect(of('Revise')[0]).toMatchObject({ at: Date.parse('2027-01-10T17:50:00+05:30'), when: '5:50 PM, Sunday, January 10' });
    expect(of('Still waiting: Revise')).toHaveLength(1);
    expect(of('Call home')).toHaveLength(1);
    expect(of('Drink some water').length).toBe(42);
    setTaskDone(diaryOn('2027-01-10').tasksOn('2027-01-10')[0]!, true);
    expect(schedule().some((x) => /Revise/.test(x.title))).toBe(false);
  });
  it('knows the moment behind a wall clock, also when the clocks change', () => {
    setZone('America/New_York');
    expect(new Date(momentOf('2027-03-14T01:30')).toISOString()).toBe('2027-03-14T06:30:00.000Z');
    expect(new Date(momentOf('2027-03-14T09:00')).toISOString()).toBe('2027-03-14T13:00:00.000Z');
    setZone('auto');
  });
  it('accepts only the address of a deployed script', () => {
    expect(ADDRESS.test('https://script.google.com/macros/s/AKfycbx-1_2/exec')).toBe(true);
    for (const bad of ['https://script.google.com/macros/s/AKfy/dev', 'https://script.google.com/home/projects/1/edit', 'https://evil.test/macros/s/a/exec', 'http://script.google.com/macros/s/a/exec']) expect(ADDRESS.test(bad)).toBe(false);
  });
});
