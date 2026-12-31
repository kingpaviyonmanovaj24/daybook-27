import { Check, Plus, Timer, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { clock } from '../../lib/clock';
import { Out, REVISE_AFTER, statusOptions } from './parts';
import { addProblem, ProblemRow } from './Problems';
import { setLink } from '../focus/timer';
import { setTopicStep } from '../../logic/actions';
import { useDiary } from '../../logic/diary';
import { problemsByTopic, topicValue } from '../../logic/placement';
import { newId, patch, remove, rows } from '../../data/store';
import { CONFIDENCE, TRACK } from '../../data/constants';
import type { Topic } from '../../data/types';
import { useToday } from '../../lib/clock';
import { addDays, clampToYear, inWords, mediumDate } from '../../lib/dates';
import { webAddress } from '../../lib/web';
import { Button, IconButton } from '../../ui/button';
import { cn } from '../../ui/cn';
import { DateField } from '../../ui/dates';
import { Bar } from '../../ui/display';
import { AddLine, Chip, DraftText, InlineText, Input, Rating, Segmented, Tick } from '../../ui/forms';
import { ask, Sheet } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

export function TopicSheet({ topic, onClose }: { topic: Topic | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!topic} onOpenChange={(o) => !o && onClose()} wide title={topic?.name ?? 'Topic'} description={topic ? TRACK[topic.track].long : undefined}>
      {topic && <TopicDetail key={topic.id} topic={topic} onClose={onClose} />}
    </Sheet>
  );
}

const Heading = ({ children, note }: { children: string; note?: string }) => (
  <h3 className="mb-2 flex items-baseline justify-between gap-3 font-serif text-[1.08rem] font-medium">
    {children}
    {note && <span className="t-note font-sans">{note}</span>}
  </h3>
);

function TopicDetail({ topic: t, onClose }: { topic: Topic; onClose: () => void }) {
  const diary = useDiary();
  const today = useToday();
  const go = useNavigate();
  const save = (change: Partial<Topic>) => patch('placement_topics', t.id, change);
  const problems = (problemsByTopic(diary).get(t.id) ?? []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const projects = rows<'projects'>(diary.t.projects);
  const [adding, setAdding] = useState(false);
  const learned = t.checklist.filter((c) => c.done).length;
  const revised = () => {
    const next = clampToYear(addDays(today, REVISE_AFTER[t.confidence]!));
    const before = { revisedOn: t.revisedOn, reviseOn: t.reviseOn };
    save({ revisedOn: today, reviseOn: next });
    toastUndo(`Revised. Next look ${inWords(next, today)}`, () => void save(before));
  };
  return (
    <div className="space-y-7">
      <div>
        <Segmented
          size="sm"
          value={t.status}
          label="Status"
          options={statusOptions}
          onChange={(status) => {
            save({ status, completedOn: status === 'solid' ? clock().today : null });
            if (status === 'solid') toast(`${t.name} completed`, { kind: 'milestone', detail: 'It counts in full towards your preparation.' });
          }}
        />
        <Bar value={topicValue(t)} label={`${t.name} progress`} className="mt-4" thick />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Rating value={t.confidence} onChange={(confidence) => save({ confidence })} label="Confidence" words={CONFIDENCE} clearable />
          <Button
            size="sm"
            icon={Timer}
            onClick={() => {
              setLink({ type: 'placement', id: t.id, label: t.name });
              go('/focus/timer');
            }}
          >
            Focus on this
          </Button>
        </div>
      </div>

      <section>
        <Heading note={t.checklist.length ? `${learned} of ${t.checklist.length}` : undefined}>Concepts</Heading>
        <ul>
          {t.checklist.map((c) => (
            <li key={c.id} className="group flex items-start gap-3 py-1.5">
              <span className="mt-0.5">
                <Tick square size={19} checked={c.done} label={`${c.done ? 'Unlearn' : 'Learned'} ${c.text}`} onChange={(v) => setTopicStep(t, c.id, v)} />
              </span>
              <InlineText saved={c.text} label="Concept" onSave={(text) => save({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, text } : x)) })} className={cn('min-w-0 flex-1', c.done && 'text-ink-2')} />
              <IconButton
                icon={X}
                label={`Remove ${c.text}`}
                className="lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
                onClick={() => {
                  save({ checklist: t.checklist.filter((x) => x.id !== c.id) });
                  toastUndo('Concept removed', () => void save({ checklist: t.checklist }));
                }}
              />
            </li>
          ))}
        </ul>
        <AddLine placeholder="Add a concept" onAdd={(text) => save({ checklist: [...t.checklist, { id: newId(), text, done: false }] })} />
      </section>

      <section>
        <Heading note={t.revisedOn ? `Last revised ${mediumDate(t.revisedOn)}` : undefined}>Revision</Heading>
        <div className="flex flex-wrap items-center gap-2">
          <DateField value={t.reviseOn} onChange={(reviseOn) => save({ reviseOn })} label="Next revision" min={today} clearable placeholder="Choose when to look again" className="!w-60" />
          <Button icon={Check} onClick={revised}>
            Revised today
          </Button>
        </div>
        <p className="t-note mt-2">The next date follows your confidence: a shaky topic returns tomorrow, a solid one in a month.</p>
      </section>

      {(t.track === 'dsa' || t.track === 'language') && (
        <section>
          <Heading note={problems.length ? `${problems.filter((p) => p.status === 'solved').length} solved, ${problems.length} tried` : undefined}>Problems</Heading>
          {problems.length > 0 && (
            <ul className="mb-2 divide-y">
              {problems.map((p) => (
                <ProblemRow key={p.id} p={p} />
              ))}
            </ul>
          )}
          <Button size="sm" icon={Plus} onClick={() => addProblem(t.id)}>
            Log a problem
          </Button>
        </section>
      )}

      {(t.track === 'ai' || t.projectIds.length > 0) && (
        <section>
          <Heading>Used in</Heading>
          {projects.length ? (
            <div className="flex flex-wrap gap-1.5">
              {projects.map((p) => (
                <Chip key={p.id} on={t.projectIds.includes(p.id)} onClick={() => save({ projectIds: t.projectIds.includes(p.id) ? t.projectIds.filter((x) => x !== p.id) : [...t.projectIds, p.id] })}>
                  {p.name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="t-label">Projects you add in the Projects tab can be linked here.</p>
          )}
        </section>
      )}

      <section>
        <Heading>Resources</Heading>
        {t.resources.length > 0 && (
          <ul className="mb-2 divide-y">
            {t.resources.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-1.5">
                <Out url={r.url} className="flex-1">
                  {r.title}
                </Out>
                <IconButton
                  icon={X}
                  label={`Remove ${r.title}`}
                  onClick={() => {
                    save({ resources: t.resources.filter((x) => x.id !== r.id) });
                    toastUndo('Resource removed', () => void save({ resources: t.resources }));
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {adding ? (
          <NewResource
            onCancel={() => setAdding(false)}
            onAdd={(title, url) => {
              save({ resources: [...t.resources, { id: newId(), title, url }] });
              setAdding(false);
            }}
          />
        ) : (
          <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
            Add a link
          </Button>
        )}
      </section>

      <section>
        <Heading>Notes</Heading>
        <DraftText minRows={5} saved={t.notes} onSave={(notes) => save({ notes })} placeholder="Patterns, formulas, mistakes worth remembering" aria-label={`Notes on ${t.name}`} className="leading-relaxed" />
      </section>

      {t.custom && (
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          onClick={async () => {
            if (!(await ask({ title: `Delete \u201c${t.name}\u201d?`, body: 'Its notes and concepts go too. Logged problems stay in the log.', confirm: 'Delete', danger: true }))) return;
            onClose();
            toastUndo('Topic deleted', remove('placement_topics', t.id));
          }}
        >
          Delete this topic
        </Button>
      )}
    </div>
  );
}

function NewResource({ onAdd, onCancel }: { onAdd: (title: string, url: string) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const href = webAddress(url);
        if (!href) return setError('That does not look like a web address.');
        onAdd(title.trim() || new URL(href).hostname.replace(/^www\./, ''), href);
      }}
    >
      <Input autoFocus value={url} inputMode="url" maxLength={390} placeholder="https://" aria-label="Address" aria-invalid={!!error} onChange={(e) => (setUrl(e.target.value), setError(''))} />
      <Input value={title} maxLength={200} placeholder="What is it?" aria-label="Title" onChange={(e) => setTitle(e.target.value)} />
      {error && <p className="text-[0.82rem] text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="primary">
          Add link
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
