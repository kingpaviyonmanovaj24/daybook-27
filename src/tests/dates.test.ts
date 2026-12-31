import { describe, expect, it } from 'vitest';
import { allZones, findZone, mayBecomeZone, zoneTitle } from '../lib/zones';
import { addDays, addMinutes, addMonths, clampToYear, dayOfYear, daysLeft, diffDays, isDateKey, longDate, monthGrid, MONTHS, monthDays, sleepSpan, weekKey, weekOf, weekday, YEAR_DAYS, zoned, clockTime, duration } from '../lib/dates';
import { describeRecurrence, nextOccurrence, occurrences, occursOn } from '../lib/recurrence';

describe('the 2027 calendar', () => {
  it('has 365 distinct days in order', () => {
    expect(YEAR_DAYS).toHaveLength(365);
    expect(new Set(YEAR_DAYS).size).toBe(365);
    expect(YEAR_DAYS[0]).toBe('2027-01-01');
    expect(YEAR_DAYS.at(-1)).toBe('2027-12-31');
    expect(MONTHS.flatMap(monthDays)).toEqual(YEAR_DAYS);
  });
  it('knows January 7 is a Thursday and the seventh day', () => {
    expect(longDate('2027-01-07')).toBe('Thursday, January 7, 2027');
    expect(dayOfYear('2027-01-07')).toBe(7);
    expect(daysLeft('2027-01-07')).toBe(358);
    expect(dayOfYear('2027-12-31')).toBe(365);
    expect(weekday('2027-01-01')).toBe(5);
  });
  it('crosses months, years and daylight-saving changes', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(diffDays('2027-03-01', '2027-04-01')).toBe(31);
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2027-11', 3)).toBe('2028-02');
    expect(addMinutes('2027-03-14T01:30', 60)).toBe('2027-03-14T02:30');
    expect(addMinutes('2027-01-01T00:10', -20)).toBe('2026-12-31T23:50');
  });
  it('rejects days that do not exist', () => {
    expect(isDateKey('2027-02-29')).toBe(false);
    expect(isDateKey('2027-02-28')).toBe(true);
    expect(isDateKey('27-2-1')).toBe(false);
  });
  it('holds the diary inside its year', () => {
    expect(clampToYear('2026-12-31')).toBe('2027-01-01');
    expect(clampToYear('2028-01-04')).toBe('2027-12-31');
    expect(clampToYear('2027-06-06')).toBe('2027-06-06');
  });
  it('starts weeks where asked and names them the same either way', () => {
    expect(weekOf('2027-01-07', 1)[0]).toBe('2027-01-04');
    expect(weekOf('2027-01-07', 0)[0]).toBe('2027-01-03');
    expect(weekKey('2027-01-07', 1)).toBe('2027-W01');
    expect(weekKey('2027-01-07', 0)).toBe('2027-W01');
    expect(weekKey('2027-01-01', 1)).toBe('2026-W53');
    expect(monthGrid('2027-01', 1).flat()).toContain('2027-01-31');
  });
  it('reads the same instant in different zones', () => {
    const at = new Date('2026-12-31T19:00:00Z');
    expect(zoned(at, 'Asia/Kolkata')).toMatchObject({ key: '2027-01-01', time: '00:30' });
    expect(zoned(at, 'America/New_York')).toMatchObject({ key: '2026-12-31', time: '14:00' });
    expect(zoned(new Date('2027-01-01T00:00:00Z'), 'UTC')).toMatchObject({ key: '2027-01-01', time: '00:00', hour: 0 });
  });
  it('writes times and durations', () => {
    expect(clockTime('00:05', '12h')).toBe('12:05 AM');
    expect(clockTime('12:00', '12h')).toBe('12:00 PM');
    expect(clockTime('18:30', '24h')).toBe('18:30');
    expect(duration(59.6)).toBe('1h');
    expect(duration(135)).toBe('2h 15m');
  });
});

describe('sleep across midnight', () => {
  it('counts from the evening before', () => {
    expect(sleepSpan('2027-01-02', '23:15', '06:45')).toEqual({ from: '2027-01-01T23:15', to: '2027-01-02T06:45', minutes: 450 });
  });
  it('keeps an after-midnight bedtime on the same day', () => {
    expect(sleepSpan('2027-01-02', '01:30', '08:00')).toEqual({ from: '2027-01-02T01:30', to: '2027-01-02T08:00', minutes: 390 });
  });
  it('works for the first night of the year', () => {
    expect(sleepSpan('2027-01-01', '22:00', '06:00').from).toBe('2026-12-31T22:00');
  });
});

describe('repeating things', () => {
  it('repeats daily with an interval and an end', () => {
    expect(occurrences('2027-01-01', { freq: 'daily', interval: 3, until: '2027-01-10' }, '2027-01-01', '2027-12-31')).toEqual(['2027-01-01', '2027-01-04', '2027-01-07', '2027-01-10']);
  });
  it('repeats on chosen weekdays, every other week', () => {
    const rule = { freq: 'weekly', interval: 2, weekdays: [1, 4] } as const;
    expect(occurrences('2027-01-04', { ...rule, weekdays: [1, 4] }, '2027-01-01', '2027-01-31')).toEqual(['2027-01-04', '2027-01-07', '2027-01-18', '2027-01-21']);
  });
  it('gives the 31st to the last day of short months', () => {
    expect(occurrences('2027-01-31', { freq: 'monthly', interval: 1 }, '2027-01-01', '2027-06-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
  });
  it('keeps a leap-day birthday', () => {
    expect(occursOn('2004-02-29', { freq: 'yearly', interval: 1 }, '2027-02-28')).toBe(true);
    expect(occursOn('2004-02-29', { freq: 'yearly', interval: 1 }, '2027-03-01')).toBe(false);
  });
  it('never falls before it began', () => {
    expect(occursOn('2027-05-10', { freq: 'daily', interval: 1 }, '2027-05-09')).toBe(false);
    expect(nextOccurrence('2027-05-10', { freq: 'weekly', interval: 1 }, '2027-05-11')).toBe('2027-05-17');
    expect(nextOccurrence('2027-05-10', null, '2027-05-11')).toBeNull();
  });
  it('describes itself', () => {
    expect(describeRecurrence({ freq: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] }, '2027-01-04')).toBe('Every weekday');
    expect(describeRecurrence({ freq: 'monthly', interval: 1 }, '2027-01-22')).toBe('Monthly on the 22nd');
    expect(describeRecurrence({ freq: 'monthly', interval: 1 }, '2027-01-12')).toBe('Monthly on the 12th');
  });
});

describe('time zones', () => {
  const zones = allZones();
  it('knows places by today\u2019s name, the older one, or the city alone', () => {
    expect(findZone('Asia/Kolkata', zones)).toBe('Asia/Kolkata');
    expect(findZone('asia/calcutta', zones)).toBe('Asia/Kolkata');
    expect(findZone(' kolkata ', zones)).toBe('Asia/Kolkata');
    expect(findZone('New York', zones)).toBe('America/New_York');
    expect(findZone('Kol', zones)).toBeUndefined();
    expect(findZone('', zones)).toBeUndefined();
  });
  it('waits while a name is still being typed', () => {
    expect(mayBecomeZone('Kol', zones)).toBe(true);
    expect(mayBecomeZone('Atlantis', zones)).toBe(false);
  });
  it('offers only zones a clock can use', () => {
    for (const z of zones) expect(() => new Intl.DateTimeFormat('en', { timeZone: z })).not.toThrow();
    expect(zones).not.toContain('Asia/Calcutta');
    expect(zoneTitle('Asia/Kolkata')).toBe('India Standard Time (Asia/Kolkata)');
  });
});
