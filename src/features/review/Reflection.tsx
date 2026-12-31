import { NotebookPen, PencilLine } from 'lucide-react';
import { useNavigate } from 'react-router';
import { answer, MOOD_OF, pageOf, questionsFor, reviewId, toJournal, type Span } from '../../logic/review';
import { data, useRow, useSettings } from '../../data/store';
import type { DateKey } from '../../lib/dates';
import { cn, step } from '../../ui/cn';
import { DraftText, Rating } from '../../ui/forms';
import { toast } from '../../ui/toast';

/** The written half of a review: questions on paper, saved as they are answered. */
export function Reflection({ span, at, title, date, drafts, i = 2, className }: { span: Span; at: string; title: string; date: DateKey; drafts?: () => Record<string, string>; i?: number; className?: string }) {
  const go = useNavigate();
  const { journalLines } = useSettings();
  const row = useRow('review_entries', reviewId(span, at));
  const answers = row?.answers ?? {};
  const list = questionsFor(span, answers);
  const begun = list.some((q) => answers[q.id]);
  const page = pageOf(row);
  const fill = () => {
    const before = data().review_entries[reviewId(span, at)]?.answers ?? {};
    const drafted = drafts!();
    const added = Object.fromEntries(list.filter((q) => !before[q.id]?.trim() && drafted[q.id]).map((q) => [q.id, drafted[q.id]!]));
    const n = Object.keys(added).length;
    if (!n) {
      toast('Nothing to add', { detail: begun ? 'The questions still open have nothing recorded behind them.' : 'Nothing has been recorded for this time yet.' });
      return;
    }
    answer(span, at, added);
    toast(`${n} ${n === 1 ? 'answer' : 'answers'} started from your records`, { kind: 'done', detail: 'Change them until they sound like you.', action: { label: 'Undo', run: () => answer(span, at, Object.fromEntries(Object.keys(added).map((k) => [k, '']))) } });
  };
  return (
    <section aria-label="Reflection" className={cn('paper rise overflow-hidden', className)} style={step(i)}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-6 pt-7 sm:px-10 sm:pt-9">
        <div>
          <h2 className="font-serif text-[1.45rem] leading-tight font-medium">{title}</h2>
          <div className="mt-2.5 -ml-1.5">
            <Rating key={at} value={row?.rating ?? 0} onChange={(n) => answer(span, at, {}, n)} label="How it felt" words={MOOD_OF[span]} clearable />
          </div>
        </div>
        {drafts && (
          <button type="button" onClick={fill} className="flex h-9 items-center gap-2 rounded-control border border-current/20 px-3.5 text-[0.86rem] transition hover:border-current/50">
            <PencilLine size={15} strokeWidth={1.7} aria-hidden /> Start from my records
          </button>
        )}
      </header>
      <ol className="mt-4 px-6 pb-9 sm:px-10">
        {list.map((q) => (
          <li key={q.id} className="pt-5">
            <label className="block">
              <span className="font-serif text-[1.08rem] leading-snug font-semibold italic">{q.text}</span>
              <span className={cn('mt-1 block', journalLines && 'paper-lined')} style={{ backgroundPositionY: -3 }}>
                <DraftText
                  key={at + q.id}
                  bare
                  minRows={q.id === 'letter' ? 6 : 2}
                  maxLength={20000}
                  saved={answers[q.id] ?? ''}
                  onSave={(text) => answer(span, at, { [q.id]: text })}
                  placeholder={q.hint}
                  className="font-serif text-[1.08rem] !leading-[34px] text-paper-ink placeholder:text-paper-ink/65"
                />
              </span>
            </label>
          </li>
        ))}
      </ol>
      {(span === 'weekly' || span === 'monthly') && (begun || page) && (
        <footer className="border-t px-6 py-4 sm:px-10" style={{ borderColor: 'var(--paper-line)' }}>
          <button
            type="button"
            onClick={() => {
              const id = toJournal(span, at, date, title);
              if (!id) return;
              if (!page) toast('Kept in your journal', { kind: 'done' });
              go(`/journal/${id}`);
            }}
            className="flex items-center gap-2 rounded-md text-[0.92rem] underline decoration-current/35 underline-offset-4 transition hover:decoration-current"
          >
            <NotebookPen size={16} strokeWidth={1.6} aria-hidden /> {page ? 'Open its journal page' : 'Keep this as a journal page'}
          </button>
        </footer>
      )}
    </section>
  );
}
