/** Words for good moments. Warm, short, and never the same twice in a row. */
import type { CheerKind } from '../lib/cheer';

export const CHEERS: Record<CheerKind, readonly string[]> = {
  task: [
    'You did it! 🎉', 'Another thing off your list! ✅', 'You’re keeping your promises to yourself! 🤝', 'Progress looks good on you! ✨', 'Well done. Keep that momentum going! 🚀',
    'Today’s effort is tomorrow’s achievement! 🌟', 'One more step towards the summit! 🏔️', 'Look at you making progress! ✨', 'You’re getting closer. Keep going! 💪',
    'Small steps, big achievements! 🌱', 'Another little victory! 🎉', 'That one is behind you now. 😌', 'Steady feet, clear path. 🥾', 'The view gets better from here. 🌄',
  ],
  study: ['That’s knowledge you keep. 📚', 'A little sharper than yesterday! ✨', 'Future you says thank you. 🙌', 'One more thing you understand now! 🎉', 'Preparation, one session at a time. 💪'],
  habit: ['Consistency is becoming your strength! 🌱', 'You showed up again. 🌿', 'This is how it becomes who you are. 💚', 'Quietly keeping your word! ✨', 'Small and steady. Lovely. 🌱', 'Another day, another root. 🌳'],
  focus: ['Deep work done. Well deserved! 🧠', 'That was real attention. ✨', 'Focused, finished, and a little prouder. 🎉', 'Time well spent. Now breathe. 🌿'],
  water: ['Hydration goal completed! 💧', 'You’re taking care of yourself. Amazing work! 🌊', 'One healthy habit, one beautiful achievement! 💙', 'Hydration champion! 💧'],
  day: ['You reached today’s summit! 🏔️', 'Everything you planned is done. Enjoy the view! ✨', 'The whole day, climbed. 🌄'],
  milestone: ['Another achievement unlocked! 🎉', 'A milestone! Plant your flag. 🚩', 'Look how far you’ve climbed! 🏔️'],
  goal: ['Look how far you’ve climbed! 🏔️', 'You said you would, and you did. 🎉', 'A goal, reached. Take that in. ✨'],
  summit: ['You reached the summit of 2027! 🏔️'],
};
/** For the end of a day, by how it went. No day is ever scolded. */
export const DAY_ENDS = {
  full: ['You showed up for yourself today. That’s what matters. See you tomorrow! 🌙', 'A day you can be glad of. Rest well. 🌙', 'You kept your word to yourself today. Good night! ✨'],
  some: ['You showed up for yourself today. That’s what matters. See you tomorrow! 🌙', 'Some done, some for another day. That is how a year is made. 🌙', 'Every step counted. Sleep well. 🌙'],
  low: ['It’s okay. Tomorrow is another opportunity. 🌙', 'Quiet days belong to the year too. Rest well. 🌙', 'Be gentle with yourself tonight. The path will still be there. 🌙'],
} as const;

/** A few words with every glass, by how full the day is. */
export const sipWords = (share: number) => (share >= 1 ? 'Topped up nicely! 💙' : share >= 0.75 ? 'Almost there! 🌊' : share >= 0.5 ? 'More than halfway! 💦' : share >= 0.25 ? 'Flowing nicely! 💧' : 'A good start! 💧');

const bags = new Map<CheerKind, string[]>();
/** Draws from a shuffled bag, so every line is heard before one comes back. */
export function wordsFor(kind: CheerKind, random = Math.random): string {
  let bag = bags.get(kind) ?? [];
  if (!bag.length) {
    const all = [...CHEERS[kind]];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    // the last line of one round is not the first of the next
    const last = lastSaid.get(kind);
    if (all.length > 1 && all.at(-1) === last) all.unshift(all.pop()!);
    bag = all;
  }
  const line = bag.pop()!;
  bags.set(kind, bag);
  lastSaid.set(kind, line);
  return line;
}
const lastSaid = new Map<CheerKind, string>();
/** One fixed line for a date, so a report reads the same every time it is opened. */
export const lineOn = (list: readonly string[], date: string) => list[[...date].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length]!;
