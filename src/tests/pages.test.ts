import { beforeEach, describe, expect, it } from 'vitest';
import { add, blankDiary, diaryOn, goal, habit, mark, milestone, setToday, task } from './helpers';
import { data } from '../data/store';
import { webAddress } from '../lib/web';
import { addDays, weekKey, YEAR_DAYS } from '../lib/dates';
import { BOARD, freeSpot, moved, resized, tidied, turned, type Place } from '../logic/board';
import { writeEntry } from '../logic/entries';
import { habitRate, isArchived } from '../logic/habits';
import { summarise } from '../logic/insights';
import { addMonthlyGoal, carryGoal, draftReset, goalsOfMonth, letGo, monthToPlan, monthWaiting, plan } from '../logic/reset';
import { answer, dayOfKey, isBegun, pageOf, periodKey, toJournal } from '../logic/review';
import { byMonth, goalsDuring, goalsTouched, lanesOf, weeksOfMonth } from '../logic/tracking';
import { keepsakes } from '../logic/vault';
import { dotOf, yearStats } from '../logic/year';

const water = (date: string, ml = 500, time = '09:00') => add('water_logs', { date, time, ml });
const focus = (date: string, minutes: number, change = {}) => add('focus_sessions', { date, startedAt: `${date}T10:00`, endedAt: `${date}T10:${String(minutes).padStart(2, '0')}`, mode: 'focus', planned: minutes, minutes, complete: true, linkType: 'none', linkId: null, label: '', ...change });

beforeEach(() => {
  blankDiary();
  setToday('2027-03-14');
});

describe('the year in colour', () => {
  it('leaves a day without records grey and never calls it a bad one', () => {
    const d = diaryOn('2027-03-14');
    expect(dotOf(d, '2027-03-01', 'productivity')).toMatchObject({ level: 0, color: null, value: null });
    expect(dotOf(d, '2027-03-20', 'productivity')).toMatchObject({ status: 'future', color: null });
    expect(yearStats(d)).toMatchObject({ elapsed: 73, active: 0, completion: null, bestMonth: null });
  });
  it('lets a rest day neither add to a streak nor end it', () => {
    for (const day of ['2027-03-10', '2027-03-11', '2027-03-13']) water(day);
    add('day_notes', { id: 'day:2027-03-12', date: '2027-03-12', important: '', mainGoal: '', improve: '', lookForward: '', wellness: [], healthNote: '', rest: true, milestone: '', cheered: [] });
    expect(yearStats(diaryOn('2027-03-14')).streak).toEqual({ best: 3, current: 3 });
    water('2027-03-08');
    expect(yearStats(diaryOn('2027-03-14')).streak.best).toBe(3);
  });
});

describe('tracking', () => {
  it('splits a night over the two days it touches', () => {
    add('sleep_logs', { id: 'sleep:2027-03-13', date: '2027-03-13', bedtime: '2027-03-12T23:00', wake: '2027-03-13T06:30', minutes: 450, quality: 4, notes: '' });
    const d = diaryOn('2027-03-14');
    const asleep = (date: string) => lanesOf(d, date)[0]!.marks.map((m) => [m.from, m.to]);
    expect(asleep('2027-03-12')).toEqual([[1380, 1440]]);
    expect(asleep('2027-03-13')).toEqual([[0, 390]]);
    expect(asleep('2027-03-11')).toEqual([]);
  });
  it('names a goal once however often it was worked on', () => {
    const g = goal();
    const t = task('2027-03-14', { title: 'Two sums', done: true, goalId: g.id });
    focus('2027-03-14', 25, { linkType: 'task', linkId: t.id });
    focus('2027-03-14', 25, { linkType: 'goal', linkId: g.id });
    milestone(g.id, { title: 'Arrays', done: true, completedOn: '2027-03-14' });
    expect(goalsTouched(diaryOn('2027-03-14'), '2027-03-14')).toEqual([{ goal: g, by: ['Two sums', 'focused time', 'Arrays'] }]);
    expect(goalsTouched(diaryOn('2027-03-14'), '2027-03-13')).toEqual([]);
  });
  it('cuts the weeks of a month to that month', () => {
    const weeks = weeksOfMonth('2027-03', 1);
    expect(weeks.map((w) => w.length)).toEqual([7, 7, 7, 7, 3]);
    expect(weeks.flat()).toHaveLength(31);
    expect(weeksOfMonth('2027-01', 1)[0]).toEqual(['2027-01-01', '2027-01-02', '2027-01-03']);
  });
  it('has nothing to say about months that have not come', () => {
    focus('2027-02-02', 50);
    const m = byMonth(diaryOn('2027-03-14'));
    expect(m[1]!.values.focus).toBe(50);
    expect(m[1]!.values.habits).toBeNull();
    expect(m[3]!.values.focus).toBeNull();
  });
  it('lists the goals that were open during a stretch of days', () => {
    goal({ title: 'All year' });
    goal({ title: 'Done early', status: 'completed', completedOn: '2027-01-20' });
    goal({ title: 'Later', startDate: '2027-06-01' });
    goal({ title: 'Put away', status: 'archived' });
    const names = (a: string, b: string) => goalsDuring(diaryOn('2027-03-14'), a, b).map((g) => g.goal.title);
    expect(names('2027-01-01', '2027-01-31')).toEqual(['All year', 'Done early']);
    expect(names('2027-02-01', '2027-02-28')).toEqual(['All year']);
  });
});

describe('reviews', () => {
  it('finds its way back from every key', () => {
    for (const start of [0, 1] as const)
      for (const d of YEAR_DAYS.filter((_, i) => i % 5 === 0)) {
        const back = dayOfKey('weekly', weekKey(d, start));
        expect(periodKey('weekly', back, start)).toBe(weekKey(d, start));
      }
    expect(dayOfKey('monthly', '2027-04')).toBe('2027-04-01');
  });
  it('forgets an answer that was emptied', () => {
    answer('daily', '2027-03-14', { learned: 'Patience' });
    expect(isBegun(data().review_entries['review:daily:2027-03-14'])).toBe(true);
    answer('daily', '2027-03-14', { learned: '  ' });
    expect(isBegun(data().review_entries['review:daily:2027-03-14'])).toBe(false);
  });
  it('becomes one journal page, which later calls leave alone', () => {
    expect(toJournal('weekly', '2027-W10', '2027-03-14', 'Week 10')).toBeNull();
    answer('weekly', '2027-W10', { highlights: 'Rain <on> the terrace' });
    const id = toJournal('weekly', '2027-W10', '2027-03-14', 'Week 10')!;
    expect(data().journal_entries[id]).toMatchObject({ type: 'weekly', date: '2027-03-14', words: 4 });
    expect(data().journal_entries[id]!.html).toContain('Rain &lt;on&gt; the terrace');
    answer('weekly', '2027-W10', { highlights: 'Changed' });
    expect(toJournal('weekly', '2027-W10', '2027-03-14', 'Week 10')).toBe(id);
    expect(data().journal_entries[id]!.html).not.toContain('Changed');
    expect(pageOf(data().review_entries['review:weekly:2027-W10'])).toBe(id);
  });
});

describe('the monthly reset', () => {
  it('turns to the next month in its last three days, and never past December', () => {
    expect(monthToPlan('2027-03-28')).toBe('2027-03');
    expect(monthToPlan('2027-03-29')).toBe('2027-04');
    expect(monthToPlan('2027-02-26')).toBe('2027-03');
    expect(monthToPlan('2027-12-31')).toBe('2027-12');
  });
  it('asks only around the turn of an unplanned month', () => {
    expect(monthWaiting(diaryOn('2027-03-14'))).toBeNull();
    expect(monthWaiting(diaryOn('2027-03-30'))).toBe('2027-04');
    expect(monthWaiting(diaryOn('2027-04-04'))).toBe('2027-04');
    plan('2027-04', { theme: 'Finish' });
    expect(monthWaiting(diaryOn('2027-04-04'))).toBeNull();
  });
  it('keeps two changes made to the same plan', () => {
    plan('2027-04', { theme: 'Finish' });
    plan('2027-04', { priorities: ['Graphs', '', ''] });
    expect(data().monthly_plans['plan:2027-04']).toMatchObject({ theme: 'Finish', priorities: ['Graphs', '', ''] });
  });
  it('carries a goal over with everything in it', () => {
    const g = addMonthlyGoal('2027-03', 'Thirty problems');
    milestone(g.id, { done: true, completedOn: '2027-03-10' });
    expect(goalsOfMonth(diaryOn('2027-03-14'), '2027-03')).toHaveLength(1);
    carryGoal(g, '2027-04');
    const d = diaryOn('2027-04-01');
    expect(goalsOfMonth(d, '2027-03')).toHaveLength(0);
    expect(goalsOfMonth(d, '2027-04')[0]).toMatchObject({ id: g.id, startDate: '2027-03-01', targetDate: '2027-04-30' });
    expect(Object.values(data().goal_milestones)).toHaveLength(1);
  });
  it('lets a habit go on the first of the month and keeps its history', () => {
    const h = habit({ startDate: '2027-03-01' });
    for (let d = '2027-03-01'; d <= '2027-03-31'; d = addDays(d, 1)) mark(h.id, d);
    const undo = letGo([h], '2027-04');
    const ended = data().habits[h.id]!;
    expect(isArchived(ended, '2027-03-31')).toBe(false);
    expect(isArchived(ended, '2027-04-01')).toBe(true);
    const d = diaryOn('2027-04-10');
    expect(d.day('2027-03-31').habitsDue).toBe(1);
    expect(d.day('2027-04-01').habitsDue).toBe(0);
    expect(habitRate(ended, d.habitDays(h.id), '2027-03-01', '2027-04-10', '2027-04-10', { weekStart: 1, skipsAreRest: false })).toMatchObject({ done: 31, scheduled: 31 });
    undo();
    expect(data().habits[h.id]!.archivedOn).toBeNull();
  });
  it('writes a first draft only from what was recorded', () => {
    const days = YEAR_DAYS.slice(31, 59);
    expect(draftReset(summarise(diaryOn('2027-03-01'), days), '2027-02')).toEqual({ achievements: '', challenges: '' });
    task('2027-02-03', { done: true });
    task('2027-02-04', { title: 'File the form' });
    const draft = draftReset(summarise(diaryOn('2027-03-01'), days), '2027-02');
    expect(draft.achievements).toBe('I finished 1 task in February.');
    expect(draft.challenges).toBe('1 task stayed open, among them File the form.');
  });
});

describe('the vision board', () => {
  const card: Place = { x: 100, y: 100, w: 240, h: 160, tilt: 0 };
  it('keeps every card on the board', () => {
    expect(moved(card, -500, -500)).toMatchObject({ x: 4, y: 4 });
    expect(moved(card, 5000, 0).x).toBe(BOARD - 240 - 4);
  });
  it('pins the opposite corner of a turned card while it grows', () => {
    const p = { ...card, tilt: 12 };
    const corner = (q: Place) => {
      const a = (q.tilt * Math.PI) / 180;
      return [q.x + q.w / 2 - (q.w / 2) * Math.cos(a) + (q.h / 2) * Math.sin(a), q.y + q.h / 2 - (q.w / 2) * Math.sin(a) - (q.h / 2) * Math.cos(a)];
    };
    const [x, y] = corner(p);
    const [gx, gy] = corner(resized(p, 60, 40));
    expect(gx).toBeCloseTo(x!, 0);
    expect(gy).toBeCloseTo(y!, 0);
    const shape = resized(p, 60, 0, true);
    expect(shape.w / shape.h).toBeCloseTo(p.w / p.h, 2);
  });
  it('settles on straight, and never turns too far', () => {
    expect(turned(card, 1.2).tilt).toBe(0);
    expect(turned(card, 80).tilt).toBe(25);
  });
  it('finds room without covering anything', () => {
    const cards: Place[] = [];
    for (let i = 0; i < 14; i++) {
      const w = 180 + (i % 4) * 60;
      const h = 120 + (i % 3) * 70;
      cards.push({ ...freeSpot(cards, w, h), w, h, tilt: 0 });
    }
    const apart = (list: Place[]) => list.every((a, i) => list.every((b, j) => i === j || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y));
    expect(apart(cards)).toBe(true);
    expect(cards.every((c) => c.x >= 0 && c.x + c.w <= BOARD)).toBe(true);
    const tidy = tidied(cards.map((c) => ({ ...c, x: 300, y: 300 })));
    expect(apart(tidy)).toBe(true);
    expect(tidy.map((c) => c.w).sort()).toEqual(cards.map((c) => c.w).sort());
  });
});

describe('the memory vault', () => {
  it('gathers what already lives in the diary, newest first', () => {
    writeEntry('2027-01-05', 'Plain day');
    writeEntry('2027-02-01', 'The lake', { title: 'Lake', type: 'memory' });
    goal({ title: 'First goal', status: 'completed', completedOn: '2027-02-20' });
    add('memories', { kind: 'quote', title: '', text: 'Begin again.', date: '2027-01-10', mediaId: null, entryId: null });
    expect(keepsakes(data()).map((k) => [k.kind, k.title || k.text])).toEqual([['achievement', 'First goal'], ['memory', 'Lake'], ['quote', 'Begin again.']]);
  });
});

describe('web addresses', () => {
  it('accepts what people paste and refuses what is not a page', () => {
    expect(webAddress('github.com/me/app')).toBe('https://github.com/me/app');
    expect(webAddress(' http://localhost:3000 ')).toBe('http://localhost:3000/');
    for (const bad of ['', 'just words', 'javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'mailto:a@b.co']) expect(webAddress(bad)).toBeNull();
  });
});
