import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDbAdapter } from '../data/indexeddb';
import type { LocalAdapter } from '../data/adapter';
import { defaultSettings } from '../data/defaults';
import { blankTask } from '../logic/actions';
import type { JournalEntry, Row, Settings, TableName, Task } from '../data/types';
import { merge } from '../sync/merge';
import { incoming, leafName, outgoing, parseLeaf, partOf, readName, sound, TooNew } from '../sync/files';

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
  it('agrees even when both changed in the same millisecond', () => {
    const { row } = both('tasks', taskRow(), taskRow({ title: 'Laptop', updatedAt: T(5) }), taskRow({ title: 'Phone', done: true, updatedAt: T(5) }));
    expect(row).toMatchObject({ done: true });
    expect(row.updatedAt > T(5)).toBe(true);
    const { copy } = both('journal_entries', page(), page({ html: '<p>x</p>', text: 'x', updatedAt: T(5) }), page({ html: '<p>y</p>', text: 'y', updatedAt: T(5) }));
    expect(copy).not.toBeNull();
  });
  it('keeps all writing in a diary that was copied by hand and changed on both sides', () => {
    const { row, copy } = both('journal_entries', null, page({ html: '<p>x</p>', text: 'x', updatedAt: T(5) }), page({ html: '<p>y</p>', text: 'y', updatedAt: T(9) }));
    expect([(row as JournalEntry).text, (copy as JournalEntry).text]).toEqual(['y', 'x']);
    expect(both('journal_entries', null, page(), page({ mood: 'calm', updatedAt: T(5) })).copy).toBeNull();
    expect((both('tasks', null, taskRow({ notes: 'one', updatedAt: T(3) }), taskRow({ notes: 'two', done: true, updatedAt: T(4) })).row as Task)).toMatchObject({ done: true, notes: expect.stringMatching(/two[\s\S]*one/) });
    // the same record on both sides stays exactly as it is
    expect(both('tasks', null, taskRow(), taskRow()).row.updatedAt).toBe(T(0));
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
    const sent = outgoing('user_settings', mine);
    expect(Object.keys(sent).filter((k) => /lock|browser|backup/i.test(k))).toEqual([]);
    expect(incoming('user_settings', sent, mine)).toEqual(mine);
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
    const now = await db.load();
    await db.ledger.confirm((await db.ledger.pending()).map((entry) => ({ entry, row: (now[entry.table] as Row<TableName>[]).find((r) => r.id === entry.id)! })));
  };
  /** As if another device had written it, knowing what this one had sent. */
  const news = (row: Row<TableName>, table: TableName = 'tasks', known: Record<string, string> = { [db.ledger.device()]: T(0) }) => db.ledger.receive({ rows: [{ table, row, by: 'phone', v: { ...known, phone: row.updatedAt } }], removed: [] }, merge);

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
    await news(taskRow({ title: 'From the phone', updatedAt: T(5) }));
    expect((await stored())[0]!.title).toBe('From the phone');
    expect(await list()).toEqual([]);
  });
  it('merges news with a waiting change and sends the result', async () => {
    await connect();
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Mine', updatedAt: T(4) })] }]);
    await news(taskRow({ done: true, completedAt: T(5), updatedAt: T(5) }));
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
    await news(taskRow({ updatedAt: T(9) }));
    expect(await stored()).toEqual([]);
  });
  it('takes a later version, however many edits it is ahead, and joins one made apart', async () => {
    await connect();
    await db.commit([{ table: 'tasks', put: [taskRow({ title: 'Mine', updatedAt: T(4) })] }]);
    await db.ledger.confirm([{ entry: (await list())[0]!, row: taskRow({ title: 'Mine', updatedAt: T(4) }) }]);
    // the phone did not know "Mine" when it ticked the task: both stay
    await news(taskRow({ done: true, completedAt: T(5), updatedAt: T(5) }));
    expect((await stored())[0]).toMatchObject({ title: 'Mine', done: true });
    const [merged] = await list();
    expect(merged).toMatchObject({ v: { phone: T(5), [db.ledger.device()]: T(4) } });
    await db.ledger.confirm([{ entry: merged!, row: (await stored())[0]! }]);
    // forty edits later on the phone, starting from the joined one: no rival, simply newer
    await news(taskRow({ title: 'Phone', updatedAt: T(50) }), 'tasks', { [db.ledger.device()]: (await stored())[0]!.updatedAt });
    expect((await stored())[0]!.title).toBe('Phone');
    expect(await list()).toEqual([]);
    // an old copy, still lying in the phone's file, changes nothing
    await news(taskRow({ title: 'Old', updatedAt: T(5) }));
    expect((await stored())[0]!.title).toBe('Phone');
  });
  it('keeps both versions of a page that was written in two places', async () => {
    await db.commit([{ table: 'journal_entries', put: [page()] }]);
    await connect();
    await db.commit([{ table: 'journal_entries', put: [page({ html: '<p>laptop</p>', text: 'laptop', updatedAt: T(4) })] }]);
    await news(page({ html: '<p>phone</p>', text: 'phone', updatedAt: T(6) }), 'journal_entries');
    expect((await db.load()).journal_entries!.map((p) => p.text).sort()).toEqual(['laptop', 'phone']);
  });
  it('keeps what was here before signing in, even if the account once deleted it', async () => {
    await db.ledger.connect('u');
    await db.ledger.receive({ rows: [], removed: [{ table: 'tasks', id: 't', at: T(30) }] }, merge);
    expect((await stored())[0]!.updatedAt > T(30)).toBe(true);
    // but not when the whole diary was erased on purpose
    await db.ledger.receive({ rows: [], removed: [{ table: 'tasks', id: 't', at: T(40), all: true }] }, merge);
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

describe('the files in Google Drive', () => {
  const leaf = (change: object = {}) => JSON.stringify({ app: 'daybook-2027', format: 1, owner: 'me', device: 'abc', table: 'tasks', part: '2027-03', savedAt: T(0), rows: [{ row: taskRow(), v: { xyz: T(0) } }], removed: [], ...change });
  it('have a name for each table, month and device', () => {
    expect(leafName('tasks', partOf('tasks', taskRow()), 'abc')).toBe('tasks.2027-03.abc.json');
    expect(partOf('habits', taskRow())).toBe('all');
    expect(readName('tasks.2027-03.abc.json')).toEqual({ table: 'tasks', part: '2027-03', device: 'abc' });
    expect([readName('photo.1'), readName('nothing.all.abc.json'), readName('../tasks.all.a.json')]).toEqual([null, null, null]);
  });
  it('are only read when they belong to this account and make sense', () => {
    expect(parseLeaf(leaf(), 'me')!.rows[0]!.v).toEqual({ xyz: T(0), abc: T(0) });
    expect(parseLeaf(leaf(), 'somebody else')).toBeNull();
    expect(parseLeaf('{"app":', 'me')).toBeNull();
    expect(parseLeaf(leaf({ rows: [{ row: { id: 5 } }, null] }), 'me')!.rows).toEqual([]);
    expect(() => parseLeaf(leaf({ format: 2 }), 'me')).toThrow(TooNew);
    expect(sound('tasks', taskRow())).toMatchObject({ id: 't' });
    expect(sound('tasks', { ...taskRow(), title: 5 } as never)).toBeNull();
  });
});
