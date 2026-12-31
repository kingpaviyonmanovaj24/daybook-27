import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDbAdapter, STORES } from '../data/indexeddb';
import { data, hasUnsaved, openDiary, patch, put, remove, replaceDiary, retrySave, saveSettings, settings, settled, useSaveState } from '../data/store';
import { TABLES } from '../data/schema';
import { blankTask } from '../logic/actions';
import type { DataAdapter } from '../data/adapter';

let n = 0;
let name = '';
beforeEach(async () => {
  name = `test-${n++}`;
  await openDiary(await indexedDbAdapter(name));
});

describe('keeping the diary', () => {
  it('has a store for every table in the schema', () => {
    expect([...STORES].sort()).toEqual([...TABLES].sort());
  });
  it('lays out a blank diary once, with no activity in it', async () => {
    expect(settings().onboarded).toBe(false);
    expect(Object.keys(data().placement_topics)).toHaveLength(37);
    for (const t of ['tasks', 'habits', 'habit_logs', 'water_logs', 'goals', 'journal_entries', 'focus_sessions', 'placement_problems'] as const) expect(Object.keys(data()[t])).toHaveLength(0);
    remove('placement_topics', 'ai-serving');
    await settled();
    await openDiary(await indexedDbAdapter(name));
    expect(Object.keys(data().placement_topics)).toHaveLength(36);
  });
  it('survives closing and reopening', async () => {
    const t = put('tasks', { ...blankTask('2027-01-04'), title: 'Water the plants' });
    patch('tasks', t.id, { done: true });
    saveSettings({ name: 'Asha', waterTarget: 2000 });
    const gone = put('tasks', { ...blankTask('2027-01-05'), title: 'Removed' });
    const undo = remove('tasks', gone.id);
    undo();
    remove('tasks', gone.id);
    await settled();
    expect(useSaveState.getState().state).toBe('saved');
    await openDiary(await indexedDbAdapter(name));
    expect(data().tasks[t.id]).toMatchObject({ title: 'Water the plants', done: true });
    expect(data().tasks[gone.id]).toBeUndefined();
    expect(settings()).toMatchObject({ name: 'Asha', waterTarget: 2000 });
  });
  it('keeps changes on screen when saving fails, and saves them on retry', async () => {
    const real = await indexedDbAdapter(name);
    let broken = true;
    const flaky: DataAdapter = { ...real, commit: async (w) => (broken ? Promise.reject(new Error('Disk full')) : real.commit(w)) };
    await openDiary(flaky);
    const t = put('tasks', { ...blankTask('2027-01-04'), title: 'Kept' });
    await settled();
    expect(useSaveState.getState()).toMatchObject({ state: 'failed', error: 'Disk full' });
    expect(data().tasks[t.id]!.title).toBe('Kept');
    expect(hasUnsaved()).toBe(true);
    broken = false;
    await retrySave();
    expect(hasUnsaved()).toBe(false);
    expect((await real.load()).tasks).toHaveLength(1);
  });
  it('replaces everything at once when restoring', async () => {
    put('tasks', { ...blankTask('2027-01-04'), title: 'Old' });
    await replaceDiary({ tasks: [{ ...blankTask('2027-02-01'), title: 'New', id: 'a', createdAt: 'x', updatedAt: 'x' }] }, new Map([['f', new Blob(['hi'])]]));
    expect(Object.values(data().tasks).map((t) => t.title)).toEqual(['New']);
    const adapter = await indexedDbAdapter(name);
    expect((await adapter.load()).tasks).toHaveLength(1);
    expect(await (await adapter.getFile('f'))!.text()).toBe('hi');
  });
});
