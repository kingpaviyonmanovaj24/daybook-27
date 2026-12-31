import { describe, expect, it } from 'vitest';
import { readQuickText } from '../logic/quickText';
import { lineFor } from '../data/quotes';

describe('quickly typed tasks', () => {
  const t = (raw: string) => {
    const { title, start, end } = readQuickText(raw);
    return [title, start, end];
  };
  it('finds times written the usual ways', () => {
    expect(t('7pm Revise graphs')).toEqual(['Revise graphs', '19:00', null]);
    expect(t('Gym at 6:30')).toEqual(['Gym', '06:30', null]);
    expect(t('Gym at 6')).toEqual(['Gym', '18:00', null]);
    expect(t('Class 9:15am - 10:45am')).toEqual(['Class', '09:15', '10:45']);
    expect(t('Lunch 11-1pm')).toEqual(['Lunch', '11:00', '13:00']);
    expect(t('Study 7-9pm')).toEqual(['Study', '19:00', '21:00']);
    expect(t('Standup 09:30 to 09:45')).toEqual(['Standup', '09:30', '09:45']);
    expect(t('12am launch')).toEqual(['launch', '00:00', null]);
  });
  it('leaves ordinary numbers alone', () => {
    expect(t('Solve 2 problems')).toEqual(['Solve 2 problems', null, null]);
    expect(t('Read 3-4 pages')).toEqual(['Read 3-4 pages', null, null]);
    expect(t('Finish chapter 12')).toEqual(['Finish chapter 12', null, null]);
    expect(t('Buy 25 stamps')).toEqual(['Buy 25 stamps', null, null]);
  });
  it('reads category and priority, and ignores unknown tags', () => {
    expect(readQuickText('Mock interview #placement !urgent')).toMatchObject({ title: 'Mock interview', category: 'placement', priority: 'urgent' });
    expect(readQuickText('Fix bug #123')).toMatchObject({ title: 'Fix bug #123', category: null });
  });
});
it('gives January 7 its line, and never repeats on neighbouring days', () => {
  expect(lineFor(7)).toBe('Your future is built by what you do today.');
  for (let d = 1; d < 365; d++) expect(lineFor(d)).not.toBe(lineFor(d + 1));
});
