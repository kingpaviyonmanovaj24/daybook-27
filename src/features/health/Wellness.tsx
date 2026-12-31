import { Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { toggleWellness } from '../../logic/actions';
import type { Day } from '../../logic/diary';
import { newId, saveSettings, useSettings } from '../../data/store';
import { Button, IconButton } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Panel } from '../../ui/display';
import { AddLine, InlineText, Tick } from '../../ui/forms';
import { toastUndo } from '../../ui/toast';

/** Eight small kindnesses to begin with, all replaceable. */
export function WellnessPanel({ day, i }: { day: Day; i?: number }) {
  const { wellness } = useSettings();
  const [editing, setEditing] = useState(false);
  const ticked = day.note?.wellness ?? [];
  const done = wellness.filter((w) => ticked.includes(w.id)).length;
  return (
    <Panel
      i={i}
      title="Looking after yourself"
      note={editing ? 'Make the list your own.' : done === wellness.length && done > 0 ? 'All of it, today. Lovely.' : `${done} of ${wellness.length} today. Any one of them counts.`}
      actions={
        <Button size="sm" variant="ghost" icon={editing ? undefined : Pencil} onClick={() => setEditing((e) => !e)}>
          {editing ? 'Done' : 'Edit'}
        </Button>
      }
    >
      {editing ? (
        <WellnessEditor />
      ) : (
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          {wellness.map((w) => {
            const on = ticked.includes(w.id);
            return (
              <li key={w.id} className="flex items-center gap-3 py-1.5">
                <Tick checked={on} size={22} label={w.label} tint="sage" onChange={() => toggleWellness(day.date, w.id)} />
                <button type="button" tabIndex={-1} aria-hidden onClick={() => toggleWellness(day.date, w.id)} className={cn('min-w-0 flex-1 text-left transition-colors', on && 'text-ink-2')}>
                  {w.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function WellnessEditor() {
  const { wellness } = useSettings();
  return (
    <div>
      <ul className="divide-y">
        {wellness.map((w) => (
          <li key={w.id} className="flex items-center gap-2 py-1">
            <InlineText saved={w.label} label="Wellness item" onSave={(label) => saveSettings({ wellness: wellness.map((x) => (x.id === w.id ? { ...x, label: label.slice(0, 80) } : x)) })} className="min-w-0 flex-1 px-1.5 py-1" />
            <IconButton
              icon={X}
              label={`Remove ${w.label}`}
              disabled={wellness.length === 1}
              onClick={() => {
                saveSettings({ wellness: wellness.filter((x) => x.id !== w.id) });
                toastUndo(`${w.label} removed`, () => void saveSettings({ wellness }));
              }}
            />
          </li>
        ))}
      </ul>
      {wellness.length < 16 && <AddLine placeholder="Add something that helps you" onAdd={(label) => saveSettings({ wellness: [...wellness, { id: newId(), label: label.slice(0, 80) }] })} className="border-t px-1.5 pt-2" />}
    </div>
  );
}
