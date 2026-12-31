import { useMemo, useState } from 'react';
import { MoodFace, MoodPicker } from './forms';
import { useDiary } from '../../logic/diary';
import { MOOD, MOODS } from '../../data/constants';
import { dayNumber, fullDate, mediumDate, monthDays, monthName, monthOf, relativeDay, weekday, weekdayLabels, type DateKey } from '../../lib/dates';
import { cn } from '../../ui/cn';
import { Shares } from '../../ui/charts';
import { PeriodNav } from '../../ui/dates';
import { Empty, Panel } from '../../ui/display';

export function Moods() {
  const diary = useDiary();
  const { today, settings: s } = diary;
  const [date, setDate] = useState<DateKey>(today);
  const [month, setMonth] = useState<DateKey>(today);
  const m = monthOf(month);
  const days = useMemo(() => monthDays(m).map((d) => diary.day(d)), [diary, m]);
  const logged = days.filter((d) => d.mood);
  const counts = MOODS.map((x) => ({ ...x, days: logged.filter((d) => d.mood!.mood === x.id).length }));
  const notes = logged.filter((d) => d.mood!.note).reverse();
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <Panel i={1} title={date === today ? 'How do you feel?' : `How was ${relativeDay(date, today) === 'Yesterday' ? 'yesterday' : fullDate(date)}?`} note="Every mood is welcome here, and none counts for more than another.">
          <MoodPicker key={date} date={date} />
        </Panel>
        <Panel i={2} title="The month in moods" actions={<PeriodNav span="month" at={month} onGo={setMonth} />}>
          <div className="grid grid-cols-7 gap-y-1">
            {weekdayLabels(s.weekStart).map((d) => (
              <span key={d} className="t-note pb-1 text-center">
                {d}
              </span>
            ))}
            {Array.from({ length: (weekday(`${m}-01`) - s.weekStart + 7) % 7 }, (_, i) => (
              <span key={i} />
            ))}
            {days.map((d) => {
              const future = d.date > today;
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={future}
                  aria-pressed={d.date === date}
                  aria-label={`${fullDate(d.date)}: ${d.mood ? MOOD[d.mood.mood].label : 'no mood chosen'}`}
                  onClick={() => setDate(d.date)}
                  className={cn('flex flex-col items-center gap-1 rounded-well py-1.5 transition enabled:hover:bg-well', d.date === date && 'bg-well-2', future && 'opacity-40')}
                >
                  <span className={cn('t-figure text-[0.76rem] text-ink-2', d.date === today && 'rounded-full bg-accent px-1.5 text-on-accent')}>{dayNumber(d.date)}</span>
                  {d.mood ? <MoodFace mood={d.mood.mood} size={30} /> : <span className="grid size-[30px] place-items-center"><span className="size-1.5 rounded-full bg-ink-3/35" /></span>}
                </button>
              );
            })}
          </div>
        </Panel>
      </div>
      <div className="grid gap-5">
        <Panel i={3} title={`How ${monthName(m)} felt`} note={logged.length ? `${logged.length} ${logged.length === 1 ? 'day' : 'days'} with a mood` : undefined}>
          {logged.length ? (
            <Shares
              label={`Moods in ${monthName(m)}`}
              max={logged.length}
              items={counts.map((c) => ({
                id: c.id,
                label: (
                  <span className="flex items-center gap-2.5">
                    <MoodFace mood={c.id} size={20} /> {c.label}
                  </span>
                ),
                value: c.days,
                text: c.days ? `${c.days} ${c.days === 1 ? 'day' : 'days'}` : '0',
                tint: c.tint,
              }))}
            />
          ) : (
            <Empty small title="No moods this month yet">
              Choose one above and the month starts to take shape.
            </Empty>
          )}
        </Panel>
        {notes.length > 0 && (
          <Panel i={4} title="What shaped them">
            <ul className="space-y-4">
              {notes.map((d) => (
                <li key={d.date} className="flex gap-3">
                  <MoodFace mood={d.mood!.mood} size={24} />
                  <div className="min-w-0">
                    <button type="button" onClick={() => setDate(d.date)} className="t-note rounded-md hover:text-ink">
                      {mediumDate(d.date)}
                    </button>
                    <p className="leading-snug whitespace-pre-line">{d.mood!.note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
