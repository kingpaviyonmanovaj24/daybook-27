import { cn } from '../../ui/cn';

const LAST = /\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*$/u;
/** Takes the emoji at the end of a line apart from its words, so that it can be shown large. */
export function apart(line: string): { words: string; emoji: string } {
  const emoji = LAST.exec(line)?.[1] ?? '';
  return { words: emoji ? line.replace(LAST, '') : line, emoji };
}

const PLACES = [[-46, 0.05], [38, 0.2], [-14, 0.4], [60, 0.55], [-66, 0.7], [16, 0.9]] as const;
/** An emoji that pops in, with a few small ones drifting up around it. */
export function BigEmoji({ emoji, className }: { emoji: string; className?: string }) {
  if (!emoji) return null;
  return (
    <span aria-hidden className={cn('relative inline-block leading-none', className)}>
      <span className="emoji-pop inline-block">{emoji}</span>
      {PLACES.map(([x, delay]) => (
        <span key={x} className="emoji-drift absolute top-1/4 left-1/2 text-[0.36em]" style={{ '--x': `${x}%`, animationDelay: `${0.25 + delay}s`, marginLeft: `${x / 50}em` } as React.CSSProperties}>
          {emoji}
        </span>
      ))}
    </span>
  );
}
