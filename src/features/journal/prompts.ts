import type { JournalEntry } from '../../data/types';
import { QUESTIONS } from '../../logic/review';

type Kind = JournalEntry['type'];
/** Questions for a guided page. Any of them can be left unanswered. */
export const PROMPTS: Partial<Record<Kind, string[]>> = {
  daily: [
    'How was my day?',
    'What happened today?',
    'What did I accomplish?',
    'What challenged me?',
    'What did I learn?',
    'What made me happy?',
    'What am I grateful for?',
    'What could I have done better?',
    'What do I want to remember?',
    'What is my intention for tomorrow?',
  ],
  weekly: ['How did this week feel?', 'What went well?', 'What was harder than I expected?', 'What did I learn?', 'What do I want next week to be about?'],
  monthly: ['What was this month about?', 'What am I proud of?', 'What drained me, and what gave me energy?', 'What changed in me?', 'What do I carry into next month, and what do I leave here?'],
};
export const TITLE_HINT: Record<Kind, string> = {
  daily: 'Give this day a name',
  weekly: 'The week in a few words',
  monthly: 'The month in a few words',
  memory: 'What is worth keeping?',
  milestone: 'What did you reach?',
  note: 'Title',
};
const ALL = new Set([...Object.values(PROMPTS).flat(), ...Object.values(QUESTIONS).flatMap((l) => l.map((q) => q.text))]);
export const isPrompt = (line: string) => ALL.has(line.trim());
/** The writer's own words: a page without the questions that shaped it. */
export const ownWords = (text: string) =>
  text
    .split('\n')
    .filter((l) => !isPrompt(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
export const promptHtml = (kind: Kind) => (PROMPTS[kind] ?? []).map((q) => `<h3>${q}</h3><p></p>`).join('');
