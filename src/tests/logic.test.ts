import { beforeEach, describe, expect, it } from 'vitest';
import { add, blankDiary, diaryOn, goal, habit, mark, milestone, setToday, steps, task } from './helpers';
import { habitRate, streakOf } from '../logic/habits';
import { goalProgress, toPercent } from '../logic/goals';
import { dayJourney, projectedFinish, stageAt, yearJourney, yearShares } from '../logic/journey';
import { healthValue, lensValue, levelOf, scoreDay, statusOf } from '../logic/score';
import { dueBetween, nextRing, reminderTimes } from '../logic/reminders';
import { preparation, topicValue } from '../logic/placement';
import { draftDaily, draftWeekly, sleepSpread, summarise } from '../logic/insights';
import { clearRehearsal, deleteGoal, deleteTask, deleteTasks, moveTask, moveTasks, rehearsal, setHabit, setMilestone, setStep, setTaskDone } from '../logic/actions';
import { data, rows, saveSettings, settings } from '../data/store';
import { syllabusTopics } from '../data/defaults';
import { range, sleepSpan, weekOf, YEAR_DAYS } from '../lib/dates';

beforeEach(() => {
  blankDiary();
  setToday('2027-01-10');
});

describe('habits', () => {
  it('does not end a streak because today is still open', () => {
    const h = habit();
    for (const d of range('2027-01-05', '2027-01-09')) mark(h.id, d);
    expect(streakOf(h, diaryOn('2027-01-10').habitDays(h.id), '2027-01-10', 1)).toMatchObject({ current: 5, best: 5 });
  });
  it('forgives skipped and paused days, and starts again after a miss', () => {
    const h = habit({ pauses: [{ from: '2027-01-06', to: '2027-01-07' }] });
    for (const d of ['2027-01-01', '2027-01-02', '2027-01-04', '2027-01-08', '2027-01-09']) mark(h.id, d);
    mark(h.id, '2027-01-05', 'skipped');
    // the 3rd was missed; 4, 8 and 9 are done with a skip and a pause between them
    expect(streakOf(h, diaryOn('2027-01-10').habitDays(h.id), '2027-01-10', 1)).toMatchObject({ current: 3, best: 3 });
  });
  it('only expects chosen weekdays', () => {
    const h = habit({ frequency: { kind: 'weekdays', days: [1, 3, 5] } });
    for (const d of ['2027-01-01', '2027-01-04', '2027-01-06', '2027-01-08']) mark(h.id, d);
    const days = diaryOn('2027-01-10').habitDays(h.id);
    expect(streakOf(h, days, '2027-01-10', 1).current).toBe(4);
    expect(habitRate(h, days, '2027-01-01', '2027-01-10', '2027-01-10', { weekStart: 1, skipsAreRest: true }).rate).toBe(1);
  });
  it('counts weeks for flexible habits', () => {
    const h = habit({ frequency: { kind: 'weekly', times: 2 } });
    for (const d of ['2027-01-01', '2027-01-02', '2027-01-05', '2027-01-07']) mark(h.id, d);
    expect(streakOf(h, diaryOn('2027-01-12').habitDays(h.id), '2027-01-12', 1)).toEqual({ current: 2, best: 2, unit: 'week' });
    // open to today while the week is not full, and never held against a day that is over
    expect(diaryOn('2027-01-12').day('2027-01-12').habitsDue).toBe(1);
    expect(diaryOn('2027-01-12').day('2027-01-11').habitsDue).toBe(0);
  });
  it('never turns a mood, a thought or a milestone into a score', () => {
    add('mood_logs', { id: 'mood:2027-01-04', date: '2027-01-04', mood: 'calm', note: '' });
    const note = { important: '', mainGoal: '', improve: '', lookForward: '', wellness: [], healthNote: '', rest: false, milestone: '', cheered: [] };
    add('day_notes', { ...note, id: 'day:2027-01-05', date: '2027-01-05', rest: true, milestone: 'First day off', cheered: [] });
    add('day_notes', { ...note, id: 'day:2027-01-06', date: '2027-01-06', important: 'Call home' });
    const d = diaryOn('2027-01-10');
    for (const date of ['2027-01-04', '2027-01-05', '2027-01-06']) {
      expect(d.day(date)).toMatchObject({ logged: true, scored: false });
      expect(lensValue(d.day(date), 'productivity', d.settings)).toBeNull();
    }
    expect(statusOf(d.day('2027-01-05'), '2027-01-10')).toBe('rest');
  });
  const strict = { weekStart: 1, skipsAreRest: false } as const;
  it('asks a weekly habit for its share of the week, and never more than everything', () => {
    const h = habit({ frequency: { kind: 'weekly', times: 4 }, startDate: '2027-01-01' });
    const count = (today: string) => habitRate(h, diaryOn(today).habitDays(h.id), '2027-01-04', '2027-01-10', today, strict);
    expect(count('2027-01-04')).toMatchObject({ done: 0, scheduled: 1 });
    expect(count('2027-01-10')).toMatchObject({ done: 0, scheduled: 4 });
    for (const d of ['2027-01-04', '2027-01-06', '2027-01-08']) mark(h.id, d);
    expect(count('2027-01-12').rate).toBe(0.75);
    for (const d of ['2027-01-05', '2027-01-07', '2027-01-09']) mark(h.id, d);
    expect(count('2027-01-12')).toMatchObject({ rate: 1, done: 4, scheduled: 4 });
  });
  it('counts a skip as planned but not done, unless skips are rest', () => {
    const h = habit();
    mark(h.id, '2027-01-01');
    mark(h.id, '2027-01-02', 'skipped');
    const days = diaryOn('2027-01-02').habitDays(h.id);
    expect(habitRate(h, days, '2027-01-01', '2027-01-02', '2027-01-02', strict).rate).toBe(0.5);
    expect(habitRate(h, days, '2027-01-01', '2027-01-02', '2027-01-02', { ...strict, skipsAreRest: true }).rate).toBe(1);
  });
  it('is completed out of scheduled: 20, 40, 60, 80 and 100 percent of five habits', () => {
    const five = Array.from({ length: 5 }, (_, i) => habit({ name: `H${i}`, startDate: '2027-01-10' }));
    five.push(habit({ name: 'Another day', startDate: '2027-01-10', frequency: { kind: 'weekdays', days: [1] } })); // the 10th is a Sunday
    const at = () => {
      const d = diaryOn('2027-01-10');
      const day = d.day('2027-01-10');
      const p = summarise(d, ['2027-01-10']);
      const all = d.habitTotals('2027-01-01', '2027-01-31');
      return [day.habitsDone / day.habitsDue, p.habitsDone / p.habitsDue, all.rate].map((v) => Math.round(v! * 100));
    };
    expect(at()).toEqual([0, 0, 0]);
    for (const [i, want] of [20, 40, 60, 80, 100].entries()) {
      mark(five[i]!.id, '2027-01-10');
      expect(at()).toEqual([want, want, want]);
    }
    mark(five[0]!.id, '2027-01-10', 'skipped'); // the same record changes, it is not a second one
    expect(at()).toEqual([80, 80, 80]);
  });
  it('never calls one of several weekly habits everything', () => {
    const list = Array.from({ length: 4 }, () => habit({ frequency: { kind: 'weekly', times: 3 }, startDate: '2027-01-01' }));
    mark(list[0]!.id, '2027-01-05');
    const day = diaryOn('2027-01-05').day('2027-01-05');
    expect([day.habitsDone, day.habitsDue]).toEqual([1, 4]);
  });
});

describe('goal progress', () => {
  it('averages milestones, counting steps inside open ones', () => {
    const g = goal();
    milestone(g.id, { done: true });
    milestone(g.id, { steps: steps(true, false) });
    milestone(g.id);
    expect(goalProgress(diaryOn('2027-01-10'), g).value).toBeCloseTo((1 + 0.5 + 0) / 3);
  });
  it('counts loose linked tasks together as one more milestone', () => {
    const g = goal();
    milestone(g.id, { done: true });
    task('2027-01-02', { goalId: g.id, done: true });
    task('2027-01-03', { goalId: g.id });
    expect(goalProgress(diaryOn('2027-01-10'), g).value).toBeCloseTo(0.75);
  });
  it('is unmeasured, not zero percent done, when nothing is attached', () => {
    expect(goalProgress(diaryOn('2027-01-10'), goal())).toMatchObject({ unmeasured: true, percent: 0 });
  });
  it('never rounds up to finished', () => {
    expect(toPercent(0.999)).toBe(99);
    expect(toPercent(1)).toBe(100);
    expect(toPercent(0.29)).toBe(29);
  });
  it('measures a repeating task by its share of days', () => {
    const g = goal({ targetDate: '2027-01-10' });
    const t = task('2027-01-01', { goalId: g.id, repeat: { freq: 'daily', interval: 1 } });
    for (const d of range('2027-01-01', '2027-01-05')) setTaskDone(diaryOn('2027-01-10').tasksOn(d)[0]!, true);
    expect(goalProgress(diaryOn('2027-01-10'), g).value).toBeCloseTo(0.5);
    expect(data().tasks[t.id]!.done).toBe(false);
  });
});

describe('the mountain', () => {
  it('maps percentages to the seven stages', () => {
    expect([0, 10, 11, 25, 26, 40, 41, 60, 61, 80, 81, 99, 100].map(stageAt)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
  });
  it('climbs with finished tasks and habits, one equal step each', () => {
    const h = habit();
    task('2027-01-10', { done: true });
    task('2027-01-10');
    task('2027-01-10');
    mark(h.id, '2027-01-10');
    const j = dayJourney(diaryOn('2027-01-10'), '2027-01-10');
    expect(j.percent).toBe(50);
    expect(j.flags.map((f) => f.at)).toEqual([0.25, 0.5]);
    expect(dayJourney(diaryOn('2027-01-11'), '2027-01-11').percent).toBe(0);
  });
  it('is empty, not finished, on a day with no plans', () => {
    expect(dayJourney(diaryOn('2027-01-10'), '2027-01-10')).toMatchObject({ empty: true, percent: 0 });
  });
  it('weighs yearly goals above weekly ones', () => {
    const big = goal();
    milestone(big.id, { done: true });
    milestone(big.id);
    const small = goal({ horizon: 'weekly' });
    milestone(small.id, { done: true });
    const shares = yearShares(diaryOn('2027-01-10'));
    expect(shares[0]!.share).toBeCloseTo(12 / 14);
    expect(yearJourney(diaryOn('2027-01-10')).progress).toBeCloseTo((12 / 14) * 0.5 + 2 / 14);
  });
  it('plants year flags in the order milestones were reached', () => {
    const g = goal();
    milestone(g.id, { title: 'Second', done: true, completedOn: '2027-01-08' });
    milestone(g.id, { title: 'First', done: true, completedOn: '2027-01-03' });
    milestone(g.id);
    milestone(g.id);
    expect(yearJourney(diaryOn('2027-01-10')).flags).toEqual([{ at: 0.25, title: 'First' }, { at: 0.5, title: 'Second' }]);
  });
  it('only projects a finish once there is enough to go on', () => {
    expect(projectedFinish(0.2, '2027-01-05')).toBeNull();
    expect(projectedFinish(0.5, '2027-06-30')).toMatchObject({ late: false });
    expect(projectedFinish(0.1, '2027-06-30')).toMatchObject({ late: true });
  });
});

describe('activity score', () => {
  const s = () => diaryOn('2027-01-10').settings;
  it('keeps an unrecorded day apart from a poor one', () => {
    task('2027-01-05');
    const d = diaryOn('2027-01-10');
    expect(statusOf(d.day('2027-01-04'), '2027-01-10')).toBe('quiet');
    expect(statusOf(d.day('2027-01-05'), '2027-01-10')).toBe('unmarked');
    expect(lensValue(d.day('2027-01-05'), 'productivity', s())).toBeNull();
    expect(statusOf(d.day('2027-01-11'), '2027-01-10')).toBe('future');
  });
  it('never falls when something more is written down', () => {
    task('2027-01-05', { done: true });
    const before = scoreDay(diaryOn('2027-01-10').day('2027-01-05'), s()).value;
    add('water_logs', { date: '2027-01-05', time: '08:00', ml: 100 });
    add('mood_logs', { date: '2027-01-05', mood: 'sad', note: '' });
    expect(scoreDay(diaryOn('2027-01-10').day('2027-01-05'), s()).value).toBeGreaterThanOrEqual(before);
  });
  it('never charges for a first small glass, a short walk or a single tick after a good night', () => {
    const date = '2027-01-05';
    const now = () => ({ score: scoreDay(diaryOn('2027-01-10').day(date), s()).value, health: healthValue(diaryOn('2027-01-10').day(date), s()) });
    add('sleep_logs', { id: `sleep:${date}`, date, bedtime: '2027-01-04T23:00', wake: '2027-01-05T07:00', minutes: 480, quality: 0, notes: '' });
    const slept = now();
    expect(slept.health).toBe(1);
    add('water_logs', { date, time: '08:00', ml: 100 });
    const drank = now();
    expect(drank.score).toBeGreaterThanOrEqual(slept.score);
    add('exercise_logs', { date, type: 'walking', minutes: 5, km: null, notes: '' });
    const walked = now();
    expect(walked.score).toBeGreaterThanOrEqual(drank.score);
    add('day_notes', { id: `day:${date}`, date, important: '', mainGoal: '', improve: '', lookForward: '', wellness: ['stretch'], healthNote: '', rest: false, milestone: '', cheered: [] });
    const ticked = now();
    expect(ticked.score).toBeGreaterThanOrEqual(walked.score);
    expect(ticked.health).toBeGreaterThanOrEqual(walked.health!);
  });
  it('leaves tasks and habits out when none were planned', () => {
    add('journal_entries', { date: '2027-01-06', type: 'daily', title: 'A', html: '<p>a</p>', text: 'a', words: 1, tags: [], mood: null, location: '', coverId: null, favorite: false, draft: false });
    const score = scoreDay(diaryOn('2027-01-10').day('2027-01-06'), s());
    expect(score.parts.filter((p) => p.inPlay).map((p) => p.area)).toEqual(['focus', 'health', 'placement', 'journal']);
    expect(score.value).toBe(Math.round((5 / 40) * 100));
  });
  it('respects a rest day and levels', () => {
    add('day_notes', { id: 'day:2027-01-06', date: '2027-01-06', important: '', mainGoal: '', improve: '', lookForward: '', wellness: [], healthNote: '', rest: true, milestone: '', cheered: [] });
    expect(statusOf(diaryOn('2027-01-10').day('2027-01-06'), '2027-01-10')).toBe('rest');
    expect([0, 24, 25, 50, 75, 100].map((v) => levelOf(v, [25, 50, 75]))).toEqual([1, 1, 2, 3, 4, 4]);
  });
});

describe('repeating tasks', () => {
  const daily = () => task('2027-01-01', { title: 'Practise', repeat: { freq: 'daily', interval: 1 } });
  it('completes one day without touching the others', () => {
    daily();
    setTaskDone(diaryOn('2027-01-10').tasksOn('2027-01-04')[0]!, true);
    const d = diaryOn('2027-01-10');
    expect(d.tasksOn('2027-01-04')[0]!.done).toBe(true);
    expect(d.tasksOn('2027-01-05')[0]!.done).toBe(false);
    expect(d.overdue()).toHaveLength(0);
  });
  it('removes one day, the rest, or all, and can put them back', () => {
    daily();
    const undoDay = deleteTask(diaryOn('2027-01-10').tasksOn('2027-01-04')[0]!, 'day');
    expect(diaryOn('2027-01-10').tasksOn('2027-01-04')).toHaveLength(0);
    undoDay();
    expect(diaryOn('2027-01-10').tasksOn('2027-01-04')).toHaveLength(1);
    const undoAfter = deleteTask(diaryOn('2027-01-10').tasksOn('2027-01-08')[0]!, 'after');
    expect(diaryOn('2027-01-10').tasksOn('2027-01-07')).toHaveLength(1);
    expect(diaryOn('2027-01-10').tasksOn('2027-01-08')).toHaveLength(0);
    undoAfter();
    const undoAll = deleteTask(diaryOn('2027-01-10').tasksOn('2027-01-08')[0]!, 'all');
    expect(rows(data().tasks as never)).toHaveLength(0);
    undoAll();
    expect(diaryOn('2027-01-10').tasksOn('2027-01-08')).toHaveLength(1);
  });
  it('lists a backlog with the latest first, and moves or deletes it as one change', () => {
    for (const d of ['2027-01-03', '2027-01-08', '2027-01-05']) task(d);
    task('2027-01-04', { done: true });
    const list = diaryOn('2027-01-10').overdue();
    expect(list.map((x) => x.date)).toEqual(['2027-01-08', '2027-01-05', '2027-01-03']);
    const back = moveTasks(list, '2027-01-10');
    expect(diaryOn('2027-01-10').overdue()).toHaveLength(0);
    expect(diaryOn('2027-01-10').day('2027-01-10').tasks).toHaveLength(3);
    back();
    const undo = deleteTasks(diaryOn('2027-01-10').overdue());
    expect(Object.keys(data().tasks)).toHaveLength(1);
    undo();
    expect(diaryOn('2027-01-10').overdue().map((x) => x.date)).toEqual(['2027-01-08', '2027-01-05', '2027-01-03']);
  });
  it('moves a single day out of the series', () => {
    daily();
    moveTask(diaryOn('2027-01-10').tasksOn('2027-01-04')[0]!, '2027-01-05');
    expect(diaryOn('2027-01-10').tasksOn('2027-01-04')).toHaveLength(0);
    expect(diaryOn('2027-01-10').tasksOn('2027-01-05')).toHaveLength(2);
  });
});

describe('milestones and goals', () => {
  it('finishes a milestone with its last step and reopens it', () => {
    const g = goal();
    const m = milestone(g.id, { steps: steps(true, false) });
    expect(setStep(m, m.steps[1]!.id, true).finished).toBe(true);
    expect(data().goal_milestones[m.id]).toMatchObject({ done: true, completedOn: '2027-01-10' });
    setStep(data().goal_milestones[m.id]!, m.steps[0]!.id, false);
    expect(data().goal_milestones[m.id]!.done).toBe(false);
  });
  it('unlinks tasks when a goal goes, and restores everything on undo', () => {
    const g = goal();
    const m = milestone(g.id);
    const t = task('2027-01-10', { goalId: g.id, milestoneId: m.id });
    const undo = deleteGoal(g);
    expect(data().goal_milestones[m.id]).toBeUndefined();
    expect(data().tasks[t.id]!.goalId).toBeNull();
    undo();
    expect(data().tasks[t.id]!.milestoneId).toBe(m.id);
    setMilestone(m, true);
    expect(goalProgress(diaryOn('2027-01-10'), data().goals[g.id]!).percent).toBe(100);
  });
});

describe('reminders', () => {
  it('rings once per moment with a steady id', () => {
    add('reminders', { title: 'Revise DSA', notes: '', date: '2027-01-10', time: '18:00', repeat: { freq: 'daily', interval: 1 }, everyMinutes: null, untilTime: null, priority: 'high', active: true });
    const d = diaryOn('2027-01-10');
    const first = dueBetween(d, '2027-01-10T17:59', '2027-01-10T18:00');
    expect(first).toHaveLength(1);
    expect(dueBetween(d, '2027-01-10T18:00', '2027-01-10T18:30')).toHaveLength(0);
    expect(dueBetween(d, '2027-01-10T12:00', '2027-01-11T18:00').map((x) => x.due)).toEqual(['2027-01-10T18:00', '2027-01-11T18:00']);
    expect(dueBetween(d, '2027-01-10T12:00', '2027-01-10T19:00')[0]!.id).toBe(first[0]!.id);
  });
  it('reminds ahead of tasks, even from the day before', () => {
    task('2027-01-11', { title: 'Exam', start: '08:00', remind: 1440 });
    task('2027-01-10', { title: 'Call', start: '12:00', remind: 15 });
    saveSettings({ nudges: { ...settings().nudges, overdue: { on: false, after: 15 } } });
    task('2027-01-10', { title: 'Done already', start: '12:00', remind: 0, done: true });
    expect(dueBetween(diaryOn('2027-01-10'), '2027-01-10T07:00', '2027-01-10T13:00').map((x) => [x.title, x.due])).toEqual([['Exam', '2027-01-10T08:00'], ['Call', '2027-01-10T11:45']]);
  });
  it('stops asking for water once the target is met', () => {
    blankDiary({ waterTarget: 500, nudges: { water: { on: true, every: 60, from: '09:00', to: '11:00' }, bedtime: { on: false, time: '22:00' }, wake: { on: false, time: '07:00' }, journal: { on: false, time: '21:00' }, wrapUp: { on: false, time: '20:00' }, tasks: { on: false, lead: 10 }, overdue: { on: false, after: 15 } } });
    expect(dueBetween(diaryOn('2027-01-10'), '2027-01-10T00:00', '2027-01-10T23:59')).toHaveLength(3);
    add('water_logs', { date: '2027-01-10', time: '08:00', ml: 500 });
    expect(dueBetween(diaryOn('2027-01-10'), '2027-01-10T00:00', '2027-01-10T23:59')).toHaveLength(0);
  });
  it('spreads repeats across the day and finds the next ring', () => {
    expect(reminderTimes({ time: '09:00', everyMinutes: 90, untilTime: '13:00' })).toEqual(['09:00', '10:30', '12:00']);
    const r = add('reminders', { title: 'x', notes: '', date: '2027-01-04', time: '09:00', repeat: { freq: 'weekly', interval: 1 }, everyMinutes: null, untilTime: null, priority: 'low', active: true });
    expect(nextRing(r, '2027-01-04T09:00')).toBe('2027-01-11T09:00');
  });
});

describe('placement', () => {
  it('starts at zero with the whole syllabus and moves only with work', () => {
    for (const t of syllabusTopics()) add('placement_topics', t);
    expect(data().placement_topics['dsa-arrays']!.checklist.length).toBeGreaterThan(3);
    const before = preparation(diaryOn('2027-01-10'));
    expect(before).toMatchObject({ overall: 0, readiness: 0, topicsDone: 0, solved: 0, studyMinutes: 0, days: 0 });
    expect(rows<'placement_topics'>(data().placement_topics).filter((t) => t.track === 'dsa')).toHaveLength(18);
    expect(topicValue({ ...data().placement_topics['dsa-arrays']!, status: 'solid' })).toBe(1);
  });
});

describe('reviews', () => {
  it('writes drafts only from what happened', () => {
    task('2027-01-10', { title: 'Finish the resume', done: true });
    task('2027-01-10', { title: 'Call home' });
    const draft = draftDaily(diaryOn('2027-01-10'), '2027-01-10');
    expect(draft.accomplished).toBe('I finished 1 task: Finish the resume.');
    expect(draft.incomplete).toBe('One task is still open: Call home.');
    expect(draft.health).toBe('');
    expect(Object.values(draftDaily(diaryOn('2027-01-10'), '2027-01-03')).join('')).toBe('');
    const empty = summarise(diaryOn('2027-01-10'), weekOf('2027-03-01', 1));
    expect(Object.values(draftWeekly(empty)).join('')).toBe('');
  });
  it('totals a year without inventing days', () => {
    const p = summarise(diaryOn('2027-01-10'), YEAR_DAYS);
    expect(p).toMatchObject({ tasksPlanned: 0, focusMinutes: 0, activeDays: 0, best: null, score: null });
    expect(p.past).toHaveLength(10);
  });
  it('measures how steady sleep is across midnight', () => {
    const night = (date: string, bed: string, wake: string) => {
      const s = sleepSpan(date, bed, wake);
      return add('sleep_logs', { date, bedtime: s.from, wake: s.to, minutes: s.minutes, quality: 3, notes: '' });
    };
    const steady = [night('2027-01-02', '23:50', '07:50'), night('2027-01-03', '00:10', '08:10'), night('2027-01-04', '00:00', '08:00')];
    expect(sleepSpread(steady)!).toBeLessThan(15);
    expect(sleepSpread(steady.slice(0, 2))).toBeNull();
  });
});

describe('trying the diary out before the year begins', () => {
  it('offers to clear logs made early, but keeps plans', () => {
    setToday('2027-01-01');
    const h = habit({ createdAt: '2026-12-31T10:00:00.000Z' } as never);
    setHabit(h.id, '2027-01-01', 'done');
    add('water_logs', { date: '2027-01-01', time: '10:00', ml: 250 });
    const t = task('2027-01-01', { done: true, completedAt: '2026-12-31T10:00:00.000Z' });
    // records made now carry the real clock, which is before 2027 only until the year turns
    const early = rows<'water_logs'>(data().water_logs)[0]!.createdAt < new Date(2027, 0, 1).toISOString();
    expect(rehearsal().length).toBe(early ? 3 : 1);
    clearRehearsal();
    expect(data().tasks[t.id]!.done).toBe(false);
    expect(data().habits[h.id]).toBeDefined();
  });
});
