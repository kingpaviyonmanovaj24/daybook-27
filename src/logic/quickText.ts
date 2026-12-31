/** Reads a time, a priority and a category out of a quickly typed line: "7pm Revise graphs #placement !high". */
import { CATEGORIES } from '../data/constants';
import { fromMinutes } from '../lib/dates';
import type { Category, Priority } from '../data/types';

export interface QuickText {
  title: string;
  start: string | null;
  end: string | null;
  category: Category | null;
  priority: Priority | null;
}
const CLOCK = String.raw`(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?`;
const RANGE = new RegExp(String.raw`(?:^|\s)(?:from\s+|at\s+|@)?${CLOCK}\s*(?:-|\u2013|to|until)\s*${CLOCK}(?=\s|$|,)`, 'i');
const SINGLE = new RegExp(String.raw`(?:^|\s)(at\s+|@)?${CLOCK}(?=\s|$|,)`, 'gi');

function minutes(h: string, m: string | undefined, half: string | undefined): number | null {
  let hour = +h;
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  } else if (hour > 23) return null;
  return hour * 60 + +(m ?? 0);
}

export function readQuickText(raw: string): QuickText {
  let text = ` ${raw.trim()} `;
  let start: number | null = null;
  let end: number | null = null;
  let category: Category | null = null;
  let priority: Priority | null = null;

  text = text.replace(/\s!(low|medium|high|urgent)\b/i, (_, p: string) => ((priority = p.toLowerCase() as Priority), ' '));
  text = text.replace(/\s#([a-z]+)\b/i, (all, name: string) => {
    const hit = CATEGORIES.find((c) => c.id.startsWith(name.toLowerCase()) || c.label.toLowerCase().startsWith(name.toLowerCase()));
    if (!hit) return all;
    category = hit.id;
    return ' ';
  });

  const span = RANGE.exec(text);
  // "3-4 pages" is not a time; a range needs a colon or am/pm on one side
  if (span && (span[3] || span[6] || (span[2] && span[5]))) {
    const b = minutes(span[4]!, span[5], span[6]);
    let a = minutes(span[1]!, span[2], span[3] ?? span[6]);
    // "11-1pm" begins before noon
    if (a !== null && b !== null && !span[3] && span[6] && a >= b) a -= 720;
    if (a !== null && b !== null && a >= 0 && b > a) {
      start = a;
      end = b;
      text = text.replace(span[0], ' ');
    }
  }
  if (start === null) {
    for (const m of text.matchAll(SINGLE)) {
      // a bare number needs "at", a colon or am/pm before it is read as a time
      if (!m[1] && !m[3] && !m[4]) continue;
      let at = minutes(m[2]!, m[3], m[4]);
      if (at === null) continue;
      // "at 7" usually means the evening for a plan made without am or pm
      if (m[1] && !m[3] && !m[4] && +m[2]! >= 1 && +m[2]! <= 7) at += 720;
      start = at;
      text = text.replace(m[0], ' ');
      break;
    }
  }
  return {
    title: text.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''),
    start: start === null ? null : fromMinutes(start),
    end: end === null ? null : fromMinutes(end),
    category, priority,
  };
}
