import { ImagePlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { rows, useData } from '../../data/store';
import { VISION_AREAS, VISION_KINDS } from '../../data/constants';
import type { VisionItem } from '../../data/types';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Chip, Field, Input, MaybeSelect, Textarea } from '../../ui/forms';
import { ask, Dialog } from '../../ui/overlay';
import { Photo, PhotoButton } from '../../ui/photo';

type Kind = VisionItem['kind'];
export type Card = Pick<VisionItem, 'kind' | 'area' | 'title' | 'text' | 'mediaId' | 'goalId' | 'paper'>;
const WORDS: Record<Kind, { title: string; titleHint: string; text: string; textHint: string }> = {
  image: { title: 'Caption', titleHint: 'What you see when you look at it', text: '', textHint: '' },
  quote: { title: 'Who said it', titleHint: 'Leave empty if it is yours', text: 'The words', textHint: 'The sentence you want to meet every morning' },
  goal: { title: 'What it says', titleHint: 'Uses the goal\u2019s own name if left empty', text: 'A line underneath', textHint: 'What it will feel like' },
  destination: { title: 'Where', titleHint: 'Ladakh, by road', text: 'Why there', textHint: 'What you want to do first' },
  career: { title: 'What you see yourself doing', titleHint: 'Backend engineer at a team I admire', text: 'What that looks like', textHint: 'The work, the people, the kind of day' },
  milestone: { title: 'What you will have reached', titleHint: 'First salary, first gift home', text: 'A line underneath', textHint: 'How you will know' },
};
const HOME: Record<Kind, Pick<Card, 'area' | 'paper'>> = {
  image: { area: 'lifestyle', paper: 'ivory' },
  quote: { area: 'growth', paper: 'ivory' },
  goal: { area: 'growth', paper: 'sage' },
  destination: { area: 'travel', paper: 'ivory' },
  career: { area: 'career', paper: 'ink' },
  milestone: { area: 'experiences', paper: 'amber' },
};
const PAPERS: { id: VisionItem['paper']; label: string }[] = [
  { id: 'ivory', label: 'Ivory paper' },
  { id: 'sage', label: 'Sage paper' },
  { id: 'blue', label: 'Blue paper' },
  { id: 'amber', label: 'Amber paper' },
  { id: 'ink', label: 'Dark paper' },
];

export function ItemDialog({ item, kind: first, area, onSave, onClose, onDelete }: { item?: VisionItem; kind: Kind; area?: VisionItem['area'] | null; onSave: (card: Card, photo?: { width: number; height: number }) => void; onClose: () => void; onDelete?: () => void }) {
  const table = useData((s) => s.goals);
  const goals = useMemo(() => rows<'goals'>(table).filter((g) => g.status !== 'archived').map((g) => ({ id: g.id, label: g.title })), [table]);
  const [card, setCard] = useState<Card>(() => item ?? { kind: first, ...HOME[first], ...(area ? { area } : {}), title: '', text: '', mediaId: null, goalId: null });
  const [shape, setShape] = useState<{ width: number; height: number }>();
  const [touched, setTouched] = useState(false);
  const set = (c: Partial<Card>) => {
    setCard((x) => ({ ...x, ...c }));
    setTouched(true);
  };
  const { kind } = card;
  const w = WORDS[kind];
  const ready = kind === 'image' ? !!card.mediaId : kind === 'quote' ? !!card.text.trim() : kind === 'goal' ? !!(card.goalId || card.title.trim()) : !!card.title.trim();
  const save = () => ready && onSave({ ...card, title: card.title.trim(), text: card.text.trim() }, shape);
  const leave = async () => {
    if (touched && !(await ask({ title: 'Leave without pinning it?', body: 'Your changes to this card have not been saved.', confirm: 'Leave', cancel: 'Stay', danger: true }))) return;
    onClose();
  };
  const titleField = (
    <Field label={w.title} optional={kind === 'image' || kind === 'quote' || (kind === 'goal' && !!card.goalId)}>
      <Input autoFocus={kind !== 'image' && kind !== 'quote' && kind !== 'goal'} value={card.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} placeholder={w.titleHint} />
    </Field>
  );
  const goalField = (
    <Field label={kind === 'goal' ? 'Which goal' : 'Part of a goal'} group optional={kind !== 'goal'}>
      <MaybeSelect value={card.goalId} onChange={(goalId) => set({ goalId })} options={goals} none={kind === 'goal' ? 'A goal not in Daybook yet' : 'No goal'} label="Goal" />
    </Field>
  );
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && void leave()}
      title={item ? 'Edit card' : 'Pin something'}
      footer={
        <>
          {onDelete && (
            <Button variant="ghost" className="mr-auto" onClick={onDelete}>
              Take down
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} onClick={save}>
            {item ? 'Save' : 'Pin it'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {!item && (
          <div role="group" aria-label="What to pin" className="flex flex-wrap gap-1.5">
            {VISION_KINDS.map((k) => (
              <Chip key={k.id} on={kind === k.id} onClick={() => setCard((c) => ({ ...c, kind: k.id, ...HOME[k.id], ...(area ? { area } : {}) }))}>
                {k.label}
              </Chip>
            ))}
          </div>
        )}
        {kind === 'goal' && goalField}
        {kind !== 'quote' && kind !== 'image' && titleField}
        {kind !== 'image' && (
          <Field label={w.text} optional={kind !== 'quote'}>
            <Textarea autoFocus={kind === 'quote'} value={card.text} maxLength={1200} minRows={kind === 'quote' ? 3 : 2} onChange={(e) => set({ text: e.target.value })} placeholder={w.textHint} className="font-serif text-[1.05rem] leading-relaxed" />
          </Field>
        )}
        {kind === 'quote' && titleField}
        {card.mediaId ? (
          <div className="relative overflow-hidden rounded-[14px]">
            <Photo id={card.mediaId} alt="" className="max-h-64 w-full object-cover" />
            <div className="absolute right-3 bottom-3 flex gap-2">
              <PhotoButton onPhoto={(p) => (set({ mediaId: p.id }), setShape(p))} className="h-9 rounded-control bg-black/55 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/70">
                Change
              </PhotoButton>
              {kind !== 'image' && (
                <button type="button" onClick={() => set({ mediaId: null })} className="h-9 rounded-control bg-black/55 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/70">
                  Remove
                </button>
              )}
            </div>
          </div>
        ) : (
          <PhotoButton onPhoto={(p) => (set({ mediaId: p.id }), setShape(p))} className={cn('flex w-full items-center justify-center gap-2.5 rounded-[14px] border border-dashed border-ink-3/40 text-ink-2 transition hover:bg-well hover:text-ink', kind === 'image' ? 'h-36' : 'h-16')}>
            <ImagePlus size={18} strokeWidth={1.6} aria-hidden /> {kind === 'image' ? 'Choose a photo' : 'Add a photo'}
          </PhotoButton>
        )}
        {kind === 'image' && titleField}
        <Field label="Part of life" group>
          <div className="flex flex-wrap gap-1.5">
            {VISION_AREAS.map((a) => (
              <Chip key={a.id} on={card.area === a.id} onClick={() => set({ area: a.id })}>
                {a.label}
              </Chip>
            ))}
          </div>
        </Field>
        {kind !== 'goal' && goals.length > 0 && goalField}
        {kind !== 'image' && kind !== 'destination' && (
          <Field label="Paper" group>
            <div role="radiogroup" aria-label="Paper" className="flex gap-2.5">
              {PAPERS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={card.paper === p.id} aria-label={p.label} title={p.label} onClick={() => set({ paper: p.id })} className={cn('size-10 rounded-lg p-[3px] ring-1 transition hover:scale-105', card.paper === p.id ? 'ring-2 ring-accent' : 'ring-line')}>
                  <span className="board-paper block !rounded-[6px] !shadow-none" data-paper={p.id} />
                </button>
              ))}
            </div>
          </Field>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}
