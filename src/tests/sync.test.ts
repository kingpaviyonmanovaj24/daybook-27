import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDbAdapter } from '../data/indexeddb';
import type { LocalAdapter } from '../data/adapter';
import { defaultSettings } from '../data/defaults';
import { blankTask } from '../logic/actions';
import type { JournalEntry, Row, Settings, TableName, Task } from '../data/types';
import { merge } from '../sync/merge';
import { down, up, withDevice } from '../sync/rows';

const T = (s: number) => new Date(Date.UTC(2027, 2, 14, 10, 0, s)).toISOString();
const taskRow = (change: Partial<Task> = {}): Task => ({ ...blankTask('2027-03-14'), id: 't', title: 'Task', order: 1, createdAt: T(0), updatedAt: T(0), ...change }) as Task;
const page = (change: Partial<JournalEntry> = {}): JournalEntry => ({ id: 'p', createdAt: T(0), updatedAt: T(0), date: '2027-03-14', type: 'daily', title: 'Page', html: '<p>a</p>', text: 'a', words: 1, tags: [], mood: null, location: '', coverId: null, favorite: false, draft: false, ...change });
const both = (table: TableName, base: Row<TableName> | null, a: Row<TableName>, b: Row<TableName>) => {
  const [x, y] = [merge(table, base, a, b), merge(table, base, b, a)];
  // whichever device merges, the outcome is the same
  const plain = (r: typeof x) => JSON.stringify([Object.entries(r.row).sort(), r.copy && Object.entries(r.copy).sort()]);
  expect(plain(x)).toBe(plain(y));
  return x;
};

describe('two devices, one record', () => {
  it('keeps changes to different fields', () => {
    const { row } = both('tasks', taskRow(), taskRow({ title: 'Renamed', updatedAt: T(5) }), taskRow({ done: true, completedAt: T(3), updatedAt: T(3) }));
    expect(row).toMatchObject({ title: 'Renamed', done: true });
    expect(row.updatedAt > T(5)).toBe(true);
  });
  it('lets the later change stand when both changed one field', () => {
    expect(both('tasks', taskRow(), taskRow({ title: 'Earlier', updatedAt: T(3) }), taskRow({ title: 'Later', updatedAt: T(9) })).row).toMatchObject({ title: 'Later' });
  });
  it('never drops writing', () => {
    const notes = (both('tasks', taskRow(), taskRow({ notes: 'from the laptop', updatedAt: T(3) }), taskRow({ notes: 'from the phone', updatedAt: T(9) })).row as Task).notes;
    expect(notes).toMatch(/from the phone[\s\S]*from the laptop/);
    const { row, copy } = both('journal_entries', page(), page({ html: '<p>laptop</p>', text: 'laptop', updatedAt: T(3) }), page({ html: '<p>phone</p>', text: 'phone', tags: ['x'], updatedAt: T(9) }));
    expect([(row as JournalEntry).text, (copy as JournalEntry).text, (row as JournalEntry).tags]).toEqual(['phone', 'laptop', ['x']]);
    expect(both('journal_entries', page(), page({ mood: 'calm', updatedAt: T(9) }), page({ html: '<p>b</p>', text: 'b', updatedAt: T(3) })).copy).toBeNull();
  });
  it('joins settings and ticks made apart', () => {
    const s = (change: Partial<Settings>): Settings => ({ ...defaultSettings(), onboarded: true, createdAt: T(0), updatedAt: T(0), ...change });
    const { row } = both('user_settings', s({}), s({ waterTarget: 3000, updatedAt: T(3) }), s({ theme: 'night', nudges: { ...defaultSettings().nudges, wake: { on: true, time: '06:00' } }, updatedAt: T(9) }));
    expect(row).toMatchObject({ waterTarget: 3000, theme: 'night' });
    const note = (wellness: string[], updatedAt: string) => ({ id: 'day:2027-03-14', date: '2027-03-14', important: '', mainGoal: '', improve: '', lookForward: '', healthNote: '', rest: false, milestone: '', cheered: [], wellness, createdAt: T(0), updatedAt });
    expect((both('day_notes', note(['a', 'b'], T(0)), note(['a', 'c'], T(3)), note(['a', 'b', 'd'], T(9))).row as Row<'day_notes'>).wellness.slice().sort()).toEqual(['a', 'c', 'd']);
    expect((both('day_notes', null, note(['a'], T(3)), note(['b'], T(9))).row as Row<'day_notes'>).wellness.slice().sort()).toEqual(['a', 'b']);
  });
  it('lets a blank new diary give way to one that is lived in', () => {
    const s = (change: Partial<Settings>): Settings => ({ ...defaultSettings(), createdAt: T(0), updatedAt: T(0), ...change });
    expect(both('user_settings', null, s({ updatedAt: T(9) }), s({ onboarded: true, name: 'Asha', updatedAt: T(1) })).row).toMatchObject({ name: 'Asha' });
  });
  it('sends no device-only setting, and keeps this device\u2019s own', () => {
    const mine = { ...defaultSettings(), createdAt: T(0), updatedAt: T(0), journalLock: { salt: 's', hash: 'h' }, browserNotifications: true } as Settings;
    const sent = up('user_settings', mine);
    expect(Object.keys(sent).filter((k) => /lock|browser|backup/.test(k))).toEqual([]);
    expect(withDevice('user_settings', down<'user_settings'>({ ...sent, user_id: 'u', synced_at: 'x' }), mine, {})).toEqual(mine);
  });
});

describe('the list of what the account still has to hear', () => {
  let db: LocalAdapter;
  let n = 0;
  beforeEach(async () => {
    db = await indexedDbAdapter(`ledger-${n++}`);
    await db.commit([{ table: 'tasks', put: [taskRow()] }]);
  });
  const list = async () => (await db.ledger.pending()).filter((p) => p.table === 'tasks');
  const stored = async () => (await db.load()).tasks!;
  const connect = async () => {
    await db.ledger.connect('u');
    await db.ledger.confirm((await db.ledger.pending()).map((entry) => ({ entry, row: null })));
  };

  it('is empty without an account, and holds everything when one is connected', async () => {
    expect(await db.ledger.count()).toBe(0);
    await db.ledger.connect('u');
    expect(await list()).toMatchObject([{ id: 't', base: null, gone: null }]);
  });
  it('remembers the version the account knows, however often it changes', async () => {
    await connect();
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'One', updatedAt: T(1) })] }]);
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Two', updatedAt: T(2) })] }]);
    const [p] = await list();
    expect(p).toMatchObject({ rev: 2, base: { title: 'Task' } });
    // changed again while it was being sent: it stays on the list
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Three', updatedAt: T(3) })] }]);
    await db.ledger.confirm([{ entry: p!, row: taskRow({ title: 'Two', updatedAt: T(2) }) }]);
    expect(await list()).toMatchObject([{ base: { title: 'Two' } }]);
    await db.ledger.confirm([{ entry: (await list())[0]!, row: null }]);
    expect(await list()).toEqual([]);
  });
  it('takes in news without answering it', async () => {
    await connect();
    await db.ledger.receive({ rows: [{ table: 'tasks', row: taskRow({ title: 'From the phone', updatedAt: T(5) }) }], removed: [] }, merge);
    expect((await stored())[0]!.title).toBe('From the phone');
    expect(await list()).toEqual([]);
  });
  it('merges news with a waiting change and sends the result', async () => {
    await connect();
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Mine', updatedAt: T(4) })] }]);
    await db.ledger.receive({ rows: [{ table: 'tasks', row: taskRow({ done: true, completedAt: T(5), updatedAt: T(5) }) }], removed: [] }, merge);
    expect((await stored())[0]).toMatchObject({ title: 'Mine', done: true });
    expect(await list()).toMatchObject([{ base: { done: true } }]);
  });
  it('respects deletions, unless the record was changed after them', async () => {
    await connect();
    await db.ledger.receive({ rows: [], removed: [{ table: 'tasks', id: 't', at: T(5) }] }, merge);
    expect(await stored()).toEqual([]);
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Later', updatedAt: T(9) })] }]);
    await db.ledger.receive({ rows: [], removed: [{ table: 'tasks', id: 't', at: T(5) }] }, merge);
    expect(await stored()).toHaveLength(1);
    // deleted here, after everything the account knows, even with this device's clock behind
    await db.commit([{ table: 'tasks', remove: ['t'] }]);
    expect((await list())[0]!.gone! > T(9)).toBe(true);
    await db.ledger.receive({ rows: [{ table: 'tasks', row: taskRow({ updatedAt: T(9) }) }], removed: [] }, merge);
    expect(await stored()).toEqual([]);
  });
  it('fetches a missing photo once', async () => {
    let asked = 0;
    db.ledger.whenMissing(async () => (asked++, new Blob(['x'])));
    expect(await (await db.getFile('p'))!.text()).toBe('x');
    await db.getFile('p');
    expect(asked).toBe(1);
  });
});
