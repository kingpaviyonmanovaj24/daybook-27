/** The diary in forms other programs can read: the journal as Markdown, and the records as spreadsheets. */
import { ENTRY_TYPE, EXERCISE, MOOD, SUBJECT } from '../data/constants';
import { readFile, rows } from '../data/store';
import { longDate, YEAR_DAYS } from '../lib/dates';
import type { Entry } from '../lib/zip';
import type { Diary } from './diary';
import { scoreDay } from './score';

/* ---- journal ---------------------------------------------------------- */

const MARKS: Record<string, string> = { STRONG: '**', B: '**', EM: '*', I: '*', S: '~~', CODE: '`' };
function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof HTMLElement)) return '';
  if (node.tagName === 'BR') return '  \n';
  const inner = [...node.childNodes].map(inline).join('');
  if (node.tagName === 'A') return `[${inner}](${node.getAttribute('href') ?? ''})`;
  const mark = MARKS[node.tagName];
  return mark && inner.trim() ? `${mark}${inner}${mark}` : inner;
}
const PLAIN = new Set(['STRONG', 'B', 'EM', 'I', 'U', 'S', 'CODE', 'A', 'SPAN', 'BR', 'MARK', 'LABEL']);
function blocks(parent: Element, photo: (id: string) => string): string {
  const out: string[] = [];
  const loose = [...parent.childNodes].every((n) => !(n instanceof HTMLElement) || PLAIN.has(n.tagName));
  if (loose) return inline(parent).trim();
  for (const el of parent.children) {
    const media = el.getAttribute('data-media');
    if (media) out.push(photo(media));
    else if (/^H[1-6]$/.test(el.tagName)) out.push(`${'#'.repeat(Math.min(6, Number(el.tagName[1]) + 1))} ${inline(el).trim()}`);
    else if (el.tagName === 'UL' || el.tagName === 'OL') {
      out.push(
        [...el.children]
          .map((li, i) => {
            const ticked = li.getAttribute('data-checked');
            const mark = ticked !== null ? `- [${ticked === 'true' ? 'x' : ' '}] ` : el.tagName === 'OL' ? `${i + 1}. ` : '- ';
            // a ticked line keeps its words in a second element, after the box
            const body = ticked !== null ? (li.querySelector(':scope > div') ?? li) : li;
            return mark + blocks(body, photo).replace(/\n/g, `\n${' '.repeat(mark.length)}`);
          })
          .join('\n'),
      );
    } else if (el.tagName === 'BLOCKQUOTE') out.push(blocks(el, photo).replace(/^/gm, '> '));
    else if (el.tagName === 'HR') out.push('---');
    else if (el.tagName === 'PRE') out.push(`\`\`\`\n${el.textContent ?? ''}\n\`\`\``);
    else out.push(PLAIN.has(el.tagName) || el.tagName === 'P' ? inline(el).trim() : blocks(el, photo));
  }
  return out.filter(Boolean).join('\n\n');
}

export async function journalFiles(diary: Diary): Promise<Entry[]> {
  const media = diary.t.journal_media;
  const used = new Map<string, string>();
  const photo = (id: string) => {
    const m = media[id];
    if (!m) return '';
    if (!used.has(id)) used.set(id, `photos/${String(used.size + 1).padStart(3, '0')}.${m.type.split('/')[1]?.replace('jpeg', 'jpg').replace(/\W.*/, '') ?? 'img'}`);
    return `![${m.name.replace(/[[\]\n]/g, ' ')}](${used.get(id)})`;
  };
  const pages = rows<'journal_entries'>(diary.t.journal_entries)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((e) => {
      const about = [ENTRY_TYPE[e.type].label, e.mood && MOOD[e.mood].label, e.location, e.tags.map((t) => `#${t.replace(/\s+/g, '-')}`).join(' ')].filter(Boolean).join(' \u00b7 ');
      const body = blocks(new DOMParser().parseFromString(e.html, 'text/html').body, photo);
      return [`## ${longDate(e.date)}${e.title ? `: ${e.title}` : ''}`, `*${about}*`, e.coverId ? photo(e.coverId) : '', body].filter(Boolean).join('\n\n');
    });
  const files: Entry[] = [{ name: 'journal.md', data: `# My journal, 2027\n\n${pages.join('\n\n---\n\n')}\n` }];
  for (const [id, name] of used) {
    const file = await readFile(id);
    if (file) files.push({ name, data: file });
  }
  return files;
}

/* ---- spreadsheets ------------------------------------------------------- */

type Cell = string | number | boolean | null | undefined;
export function csv(header: string[], lines: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v === null || v === undefined) return '';
    let s = typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
    // a spreadsheet would run text like =SUM() instead of showing it
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // the mark at the start tells Excel the text is UTF-8
  return `\ufeff${[header, ...lines].map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`;
}
const byDate = <T extends { date: string }>(list: T[]) => [...list].sort((a, b) => a.date.localeCompare(b.date));

export function sheets(diary: Diary): Entry[] {
  const { t } = diary;
  const days = YEAR_DAYS.filter((d) => d <= diary.today).map((d) => diary.day(d)).filter((d) => d.logged || d.planned);
  const goal = (id: string | null) => (id ? (t.goals[id]?.title ?? '') : '');
  return [
    {
      name: 'days.csv',
      data: csv(
        ['Date', 'Tasks planned', 'Tasks finished', 'Habits due', 'Habits kept', 'Water ml', 'Sleep minutes', 'Exercise minutes', 'Mood', 'Focus minutes', 'Study minutes', 'Problems solved', 'Journal words', 'Activity score'],
        days.map((d) => [d.date, d.tasksPlanned, d.tasksDone, d.habitsDue, d.habitsDone, d.water || null, d.sleep?.minutes, d.moveMinutes || null, d.mood && MOOD[d.mood.mood].label, Math.round(d.focusMinutes) || null, d.studyMinutes || null, d.problems.filter((p) => p.status === 'solved').length || null, d.entries.reduce((n, e) => n + e.words, 0) || null, d.logged ? scoreDay(d, diary.settings).value : null]),
      ),
    },
    { name: 'tasks.csv', data: csv(['Date', 'Task', 'Category', 'Priority', 'Start', 'End', 'Finished', 'Skipped', 'First planned for', 'Repeats', 'Goal', 'Notes'], byDate(rows<'tasks'>(t.tasks)).map((x) => [x.date, x.title, x.category, x.priority, x.start, x.end, x.done, !!x.skippedAt, x.moves[0]?.date ?? null, !!x.repeat, goal(x.goalId), x.notes])) },
    { name: 'goals.csv', data: csv(['Goal', 'Area', 'Length', 'From', 'Until', 'Status', 'Reached on', 'Notes'], rows<'goals'>(t.goals).map((g) => [g.title, g.area, g.horizon, g.startDate, g.targetDate, g.status, g.completedOn, g.notes])) },
    { name: 'habits.csv', data: csv(['Date', 'Habit', 'Record'], byDate(rows<'habit_logs'>(t.habit_logs)).map((l) => [l.date, t.habits[l.habitId]?.name, l.status])) },
    { name: 'sleep.csv', data: csv(['Morning of', 'Asleep', 'Awake', 'Minutes', 'Quality 1 to 5', 'Notes'], byDate(rows<'sleep_logs'>(t.sleep_logs)).map((l) => [l.date, l.bedtime.replace('T', ' '), l.wake.replace('T', ' '), l.minutes, l.quality || null, l.notes])) },
    { name: 'water.csv', data: csv(['Date', 'Time', 'ml'], byDate(rows<'water_logs'>(t.water_logs)).map((l) => [l.date, l.time, l.ml])) },
    { name: 'exercise.csv', data: csv(['Date', 'Activity', 'Minutes', 'km', 'Notes'], byDate(rows<'exercise_logs'>(t.exercise_logs)).map((l) => [l.date, EXERCISE[l.type].label, l.minutes, l.km, l.notes])) },
    { name: 'focus.csv', data: csv(['Date', 'Started', 'Minutes', 'Finished', 'Working on'], byDate(rows<'focus_sessions'>(t.focus_sessions)).filter((f) => f.mode === 'focus').map((f) => [f.date, f.startedAt.slice(11), Math.round(f.minutes), f.complete, f.label])) },
    { name: 'study.csv', data: csv(['Date', 'Session', 'Subject', 'Topic', 'Planned minutes', 'Actual minutes', 'Notes'], byDate(rows<'placement_study_sessions'>(t.placement_study_sessions)).map((x) => [x.date, x.title, SUBJECT[x.subject].label, x.topicId && t.placement_topics[x.topicId]?.name, x.planned, x.actual, x.notes])) },
    { name: 'problems.csv', data: csv(['Date', 'Problem', 'Topic', 'Difficulty', 'Status', 'Source', 'Link', 'Notes'], byDate(rows<'placement_problems'>(t.placement_problems)).map((p) => [p.date, p.title, t.placement_topics[p.topicId]?.name, p.difficulty, p.status, p.source, p.url, p.notes])) },
  ];
}
