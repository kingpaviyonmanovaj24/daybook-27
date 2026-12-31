import { beforeEach, describe, expect, it } from 'vitest';
import { add, blankDiary, diaryOn, habit, mark, setToday, task } from './helpers';
import { CHEERS, wordsFor } from '../data/cheers';
import { data, saveSettings, settings } from '../data/store';
import { onCheer, type Cheer } from '../lib/cheer';
import { apart } from '../features/cheer/Emoji';
import { addWater, moveTask, moveTasks, setTaskDone, setTaskSkipped, setWaterTarget } from '../logic/actions';
import { findTask } from '../logic/diary';
import { dayJourney } from '../logic/journey';
import { differs, monthStats, refreshMonth, statsOf, writeMonthReviews } from '../logic/month';
import { dueBetween } from '../logic/reminders';
import { bringAlong, lastDayOver, leaveBehind, leftovers, reportId, tellDay, unreadReport, writeReports } from '../logic/report';
import { scoreDay } from '../logic/score';
import { taskStatus } from '../logic/tasks';

let heard: Cheer[] = [];
beforeEach(() => {
  blankDiary({ waterTarget: 2500 });
  setToday('2027-01-10');
  heard = [];
});
onCheer((c) => void heard.push(c));
const on = (d: string) => diaryOn(d).tasksOn(d);

describe('celebrations', () => {
  it('cheer only when a task goes from open to finished', () => {
    task('2027-01-10');
    setTaskDone(on('2027-01-10')[0]!, true);
    setTaskDone(on('2027-01-10')[0]!, true);
    diaryOn('2027-01-10').day('2027-01-10');
    expect(heard.map((c) => c.kind)).toEqual(['task']);
    setTaskDone(on('2027-01-10')[0]!, false);
    expect(heard).toHaveLength(1);
  });
  it('move the climber one step for each task', () => {
    for (let i = 0; i < 4; i++) task('2027-01-10', { order: i });
    const at = () => dayJourney(diaryOn('2027-01-10'), '2027-01-10').percent;
    const seen = [at()];
    for (let i = 0; i < 4; i++) {
      setTaskDone(on('2027-01-10')[i]!, true);
      seen.push(at());
    }
    expect(seen).toEqual([0, 25, 50, 75, 100]);
  });
  it('mark each water goal once a day, when it is reached', () => {
    const drink = (n: number) => {
      addWater(n, '2027-01-10');
      return Math.round((diaryOn('2027-01-10').day('2027-01-10').water / settings().waterTarget!) * 100);
    };
    expect([500, 500, 500, 500].map(drink)).toEqual([20, 40, 60, 80]);
    expect(heard).toHaveLength(0);
    expect(drink(500)).toBe(100);
    expect(heard.map((c) => c.kind)).toEqual(['water']);
    drink(250);
    expect(heard).toHaveLength(1);
    // a higher goal is a new goal
    setWaterTarget(3500);
    drink(500);
    expect(heard).toHaveLength(1);
    drink(500);
    expect(heard).toHaveLength(2);
    drink(500);
    // a lower one was already behind us
    setWaterTarget(2000);
    setWaterTarget(3500);
    drink(250);
    expect(heard).toHaveLength(2);
  });
  it('also mark it when a new target makes today\u2019s water enough', () => {
    addWater(1500, '2027-01-10');
    addWater(5000, '2027-01-09'); // another day says nothing about today
    expect(heard).toHaveLength(0);
    setWaterTarget(2000);
    expect(heard).toHaveLength(0);
    setWaterTarget(1500);
    setWaterTarget(1000);
    expect(heard.map((c) => c.kind)).toEqual(['water']);
  });
  it('carry an emoji in every line', () => {
    for (const lines of Object.values(CHEERS)) for (const l of lines) expect(apart(l).emoji, l).not.toBe('');
    expect(apart('One more step towards the summit! \u{1F3D4}\uFE0F')).toEqual({ words: 'One more step towards the summit!', emoji: '\u{1F3D4}\uFE0F' });
  });
  it('recalculate against a new target and keep every glass', () => {
    for (const n of [500, 1000]) addWater(n, '2027-01-10');
    saveSettings({ waterTarget: 3000 });
    const { water, waterLogs } = diaryOn('2027-01-10').day('2027-01-10');
    expect([water, 3000 - water, water / settings().waterTarget!, waterLogs.length]).toEqual([1500, 1500, 0.5, 2]);
  });
  it('say everything once before repeating a line', () => {
    const said = CHEERS.task.map(() => wordsFor('task'));
    expect(new Set(said).size).toBe(CHEERS.task.length);
    expect(wordsFor('task')).not.toBe(said.at(-1));
  });
});

describe('the state of a task', () => {
  it('is pending, overdue, skipped or completed, and never skipped by itself', () => {
    task('2027-01-10', { title: 'Timed', start: '09:00', end: '10:00' });
    task('2027-01-10', { title: 'Loose' });
    const [timed, loose] = on('2027-01-10');
    expect(taskStatus(timed!, '2027-01-10T09:30')).toBe('pending');
    expect(taskStatus(timed!, '2027-01-10T10:01')).toBe('overdue');
    expect(taskStatus(loose!, '2027-01-10T23:59')).toBe('pending');
    expect(taskStatus(loose!, '2027-01-11T00:00')).toBe('overdue');
    const undo = setTaskSkipped(loose!, true);
    expect(taskStatus(on('2027-01-10').find((x) => x.task.title === 'Loose')!, '2027-02-01T00:00')).toBe('skipped');
    undo();
    setTaskDone(on('2027-01-10')[0]!, true);
    expect(taskStatus(on('2027-01-10')[0]!, '2027-02-01T00:00')).toBe('completed');
  });
  it('keeps a skipped day of a repeating task in view, and out of the backlog', () => {
    task('2027-01-04', { repeat: { freq: 'daily', interval: 1 } });
    setTaskSkipped(on('2027-01-10')[0]!, true);
    expect(on('2027-01-10')[0]).toMatchObject({ skipped: true, done: false });
    expect(on('2027-01-09')[0]!.skipped).toBe(false);
    const t = task('2027-01-08');
    setTaskSkipped(findTask(diaryOn('2027-01-10'), t.id)!, true);
    expect(diaryOn('2027-01-10').overdue()).toHaveLength(0);
  });
  it('remembers where a moved task came from, without a second copy', () => {
    const t = task('2027-01-08', { start: '18:00' });
    task('2027-01-08', { done: true, completedAt: '2027-01-08T10:00:00.000Z' });
    const before = scoreDay(diaryOn('2027-01-10').day('2027-01-08'), settings()).value;
    moveTask(findTask(diaryOn('2027-01-10'), t.id)!, '2027-01-10');
    moveTask(findTask(diaryOn('2027-01-10'), t.id)!, '2027-01-12');
    expect(Object.keys(data().tasks)).toHaveLength(2);
    expect(data().tasks[t.id]!.moves.map((m) => [m.date, m.start])).toEqual([['2027-01-08', '18:00'], ['2027-01-10', '18:00']]);
    expect(diaryOn('2027-01-10').movedFrom('2027-01-08')).toHaveLength(1);
    expect(before).toBeGreaterThan(0);
  });
  it('asks once before and once after its time, and not when it is done', () => {
    task('2027-01-10', { title: 'Revise', start: '18:00', end: '19:00' });
    const ring = () => dueBetween(diaryOn('2027-01-10'), '2027-01-10T00:00', '2027-01-10T23:59').map((d) => [d.source, d.due.slice(11)]);
    expect(ring()).toEqual([['task', '17:50'], ['overdue', '19:15']]);
    setTaskDone(on('2027-01-10')[0]!, true);
    expect(ring()).toEqual([]);
  });
});

describe('the daily report', () => {
  it('is written once for each finished day, from records only', () => {
    const h = habit({ startDate: '2027-01-08' });
    mark(h.id, '2027-01-09');
    task('2027-01-09', { title: 'Java', done: true, completedAt: '2027-01-09T10:00:00.000Z' });
    task('2027-01-09', { title: 'DBMS', start: '16:00' });
    task('2027-01-09', { title: 'Walk', skippedAt: '2027-01-09T10:00:00.000Z' });
    add('water_logs', { date: '2027-01-09', time: '10:00', ml: 2500 });
    expect(lastDayOver('2027-01-10')).toBe('2027-01-09');
    expect(lastDayOver('2026-12-31')).toBeNull();
    expect(lastDayOver('2028-02-01')).toBe('2027-12-31');
    expect(writeReports(diaryOn('2027-01-10'))).toBe(1); // the 8th held nothing but an unmarked habit
    expect(writeReports(diaryOn('2027-01-10'))).toBe(0);
    const told = tellDay(diaryOn('2027-01-10'), '2027-01-09');
    expect([told.by.completed, told.by.overdue, told.by.skipped].map((l) => l.map((x) => x.task.title))).toEqual([['Java'], ['DBMS'], ['Walk']]);
    expect(told.habits).toEqual(['Read']);
    expect(told.deeds.map((d) => d.id)).toEqual(['water']);
    expect(told.closing).not.toMatch(/fail|should have|only/i);
  });
  it('offers what was left, moves it once, and still tells the day as it was', () => {
    const a = task('2027-01-09', { title: 'A' });
    const b = task('2027-01-09', { title: 'B' });
    task('2027-01-01', { title: 'Every day', repeat: { freq: 'daily', interval: 1 } });
    writeReports(diaryOn('2027-01-10'));
    const d = diaryOn('2027-01-10');
    expect(unreadReport(d)?.date).toBe('2027-01-09');
    const open = leftovers(d, '2027-01-09');
    expect(open.map((x) => x.task.title)).toEqual(['A', 'B']); // the daily one is already on today
    const undo = bringAlong([open[0]!], '2027-01-09', '2027-01-10');
    expect(unreadReport(diaryOn('2027-01-10'))).toBeNull();
    expect(on('2027-01-10').filter((x) => x.task.id === a.id)).toHaveLength(1);
    expect(tellDay(diaryOn('2027-01-10'), '2027-01-09').moved.map((m) => m.task.title)).toEqual(['A']);
    expect(data().daily_reports[reportId('2027-01-09')]!.tasks).toHaveLength(3);
    undo();
    leaveBehind(leftovers(diaryOn('2027-01-10'), '2027-01-09'), '2027-01-09');
    expect(diaryOn('2027-01-10').overdue()).toHaveLength(0);
    expect(data().tasks[b.id]!.date).toBe('2027-01-09');
  });
  it('takes a corrected status, and does not forget a deleted task', () => {
    const t = task('2027-01-09', { title: 'Forgot to tick' });
    task('2027-01-09', { title: 'Stays' });
    writeReports(diaryOn('2027-01-10'));
    setTaskDone(findTask(diaryOn('2027-01-10'), t.id)!, true);
    expect(tellDay(diaryOn('2027-01-10'), '2027-01-09').by.completed).toHaveLength(1);
    const { [t.id]: _, ...rest } = data().tasks;
    expect(tellDay(Object.assign(diaryOn('2027-01-10'), { t: { ...data(), tasks: rest } }), '2027-01-09').gone.map((g) => g.title)).toEqual(['Forgot to tick']);
  });
  it('moves several as one change', () => {
    for (const n of ['A', 'B']) task('2027-01-09', { title: n });
    const undo = moveTasks(leftovers(diaryOn('2027-01-10'), '2027-01-09'), '2027-01-10');
    expect(on('2027-01-10')).toHaveLength(2);
    undo();
    expect(on('2027-01-10')).toHaveLength(0);
  });
});

describe('the monthly review', () => {
  it('is written once when the month is over and never replaced', () => {
    task('2027-01-09', { done: true, completedAt: '2027-01-09T10:00:00.000Z' });
    task('2027-01-09');
    add('water_logs', { date: '2027-01-09', time: '10:00', ml: 2500 });
    expect(writeMonthReviews(diaryOn('2027-01-31'))).toEqual([]);
    setToday('2027-02-01');
    expect(writeMonthReviews(diaryOn('2027-02-01'))).toEqual(['2027-01']);
    expect(data().reminder_log['month:2027-01']!.status).toBe('due');
    task('2027-01-20', { done: true, completedAt: '2027-01-20T10:00:00.000Z' });
    expect(writeMonthReviews(diaryOn('2027-02-01'))).toEqual([]);
    const review = data().monthly_reviews['month:2027-01']!;
    const s = statsOf(review);
    expect(s.tasks).toMatchObject({ completed: 1, pending: 1, skipped: 0, planned: 2, dailyRate: 0.5 });
    expect(s.water).toMatchObject({ total: 2500, met: 1, logged: 1 });
    // nothing logged is not zero
    expect([s.sleep, s.exercise, s.focus, s.placement, s.habits]).toEqual([null, null, null, null, null]);
    expect(differs(monthStats(diaryOn('2027-02-01'), '2027-01'), s)).toBe(true);
    refreshMonth(diaryOn('2027-02-01'), review);
    expect(statsOf(data().monthly_reviews['month:2027-01']!).tasks!.completed).toBe(2);
  });
  it('catches up on every month that was missed', () => {
    for (const d of ['2027-01-09', '2027-03-02']) task(d);
    setToday('2027-04-03');
    expect(writeMonthReviews(diaryOn('2027-04-03'))).toEqual(['2027-01', '2027-03']);
  });
});
