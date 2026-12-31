import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BackupError, eraseDiary, makeBackup, readBackup, restoreBackup } from '../data/backup';
import { indexedDbAdapter } from '../data/indexeddb';
import { data, openDiary, patch, put, readFile, saveFile, saveSettings, settings, settled } from '../data/store';
import { TABLES } from '../data/schema';
import { crc32, unzip, zip } from '../lib/zip';
import { blankTask } from '../logic/actions';
import { writeEntry } from '../logic/entries';
import { csv } from '../logic/exports';

const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe('zip files', () => {
  it('uses the checksum every other program expects', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('gives back what was put in, in any language', async () => {
    const photo = new Blob([Uint8Array.from({ length: 5000 }, (_, i) => (i * 31) % 256)]);
    const file = await zip([{ name: 'notes/día.txt', data: 'Rain on the terrace \u{1F327}\n'.repeat(200) }, { name: 'photo.webp', data: photo }, { name: 'empty.txt', data: '' }]);
    const files = await unzip(file);
    expect([...files.keys()]).toEqual(['notes/día.txt', 'photo.webp', 'empty.txt']);
    expect(text(await files.get('notes/día.txt')!())).toBe('Rain on the terrace \u{1F327}\n'.repeat(200));
    expect(await files.get('photo.webp')!()).toEqual(new Uint8Array(await photo.arrayBuffer()));
    expect((await files.get('empty.txt')!()).length).toBe(0);
    expect(file.size).toBeLessThan(6500);
  });
  it('notices damage', async () => {
    const file = new Uint8Array(await (await zip([{ name: 'a.bin', data: new Blob(['hello there']) }])).arrayBuffer());
    file[30 + 5 + 3]! ^= 1;
    await expect((await unzip(new Blob([file]))).get('a.bin')!()).rejects.toThrow('damaged');
    await expect(unzip(new Blob(['not a zip at all']))).rejects.toThrow();
  });
});

let n = 0;
const fresh = async () => openDiary(await indexedDbAdapter(`keeping-${n++}`));
beforeEach(fresh);

async function fill() {
  const t = put('tasks', { ...blankTask('2027-02-03'), title: 'Call the bank, "today"' });
  patch('tasks', t.id, { done: true });
  const photo = await saveFile(new Blob([Uint8Array.from([9, 8, 7])], { type: 'image/webp' }), 'lake.webp', { width: 3, height: 1 });
  writeEntry('2027-02-03', 'A quiet day.', { title: 'Quiet', coverId: photo });
  saveSettings({ name: 'Asha', waterTarget: 2100, journalLock: { salt: 'c2FsdA==', hash: 'aGFzaA==' } });
  await settled();
  return { task: t.id, photo };
}

describe('backups', () => {
  it('carry the whole diary to another browser', async () => {
    const { task, photo } = await fill();
    const before = structuredClone(data());
    const { file, name } = await makeBackup();
    expect(name).toMatch(/^daybook-2027-backup-\d{4}-\d\d-\d\d\.zip$/);
    await fresh();
    expect(data().tasks[task]).toBeUndefined();
    const found = await readBackup(file);
    expect(found).toMatchObject({ unread: 0, lost: 0 });
    await restoreBackup(found);
    for (const t of TABLES) if (t !== 'user_settings') expect(data()[t]).toEqual(before[t]);
    expect(settings()).toMatchObject({ name: 'Asha', waterTarget: 2100 });
    expect(new Uint8Array(await (await readFile(photo))!.arrayBuffer())).toEqual(Uint8Array.from([9, 8, 7]));
  });
  it('never carry the lock, and never remove the one on this device', async () => {
    await fill();
    const { file } = await makeBackup();
    expect(text(await (await unzip(file)).get('diary.json')!())).not.toContain('aGFzaA==');
    await restoreBackup(await readBackup(file));
    expect(settings().journalLock).toMatchObject({ hash: 'aGFzaA==' });
  });
  it('are read even when zipped again inside a folder, or made before a setting existed', async () => {
    await fill();
    const entries = await unzip((await makeBackup()).file);
    const diary = JSON.parse(text(await entries.get('diary.json')!()));
    delete diary.tables.user_settings[0].calm;
    delete diary.tables.user_settings[0].nudges;
    const again = await zip([{ name: 'my backup/diary.json', data: JSON.stringify(diary) }]);
    const found = await readBackup(again);
    expect(found).toMatchObject({ unread: 0, lost: 1 });
    expect(found.snapshot.user_settings![0]).toMatchObject({ name: 'Asha', calm: false, nudges: { bedtime: { on: false } } });
  });
  it('leave out only the records that make no sense', async () => {
    await fill();
    const diary = JSON.parse(text(await (await unzip((await makeBackup()).file)).get('diary.json')!()));
    diary.tables.tasks.push({ id: 'broken', title: 5 }, null);
    diary.tables.unknown_table = [{ id: 'x' }];
    const found = await readBackup(await zip([{ name: 'diary.json', data: JSON.stringify(diary) }]));
    expect(found.unread).toBe(2);
    expect(found.snapshot.tasks).toHaveLength(1);
  });
  it('refuse files that are something else, and change nothing', async () => {
    const { task } = await fill();
    for (const file of [new Blob(['hello']), await zip([{ name: 'a.txt', data: 'x' }]), await zip([{ name: 'diary.json', data: '{' }]), await zip([{ name: 'diary.json', data: '{"app":"other","tables":{}}' }]), await zip([{ name: 'diary.json', data: '{"app":"daybook-2027","format":99,"tables":{}}' }])])
      await expect(readBackup(file)).rejects.toBeInstanceOf(BackupError);
    expect(data().tasks[task]).toBeDefined();
  });
  it('erasing leaves a blank first page', async () => {
    const { task, photo } = await fill();
    await eraseDiary();
    expect(data().tasks[task]).toBeUndefined();
    expect(await readFile(photo)).toBeUndefined();
    expect(settings()).toMatchObject({ onboarded: false, name: '', journalLock: null });
    expect(Object.keys(data().placement_topics)).toHaveLength(37);
  });
});

describe('spreadsheets', () => {
  it('quote what needs quoting and never let text run as a formula', () => {
    expect(csv(['A', 'B'], [['one, two', 'say "hi"'], ['=SUM(A1)', -3], [null, true]])).toBe('\ufeffA,B\r\n"one, two","say ""hi"""\r\n\'=SUM(A1),-3\r\n,yes\r\n');
  });
});
