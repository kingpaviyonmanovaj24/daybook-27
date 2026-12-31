import { Archive, Check, ChevronLeft, ChevronRight, Minus, PauseCircle, Plus, Sprout } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { HabitSheet } from './HabitSheet';
import { createNew } from '../capture/capture';
import { HabitLine } from '../today/SidePanels';
import { setHabit } from '../../logic/actions';
import { habitRate, isArchived, isFlexible, pausedOn, scheduledOn, streakOf } from '../../logic/habits';
import { useDiary, type Diary } from '../../logic/diary';
import { rows, useRow } from '../../data/store';
import { addDays, addMonths, dayNumber, inYear, longDate, monthDays, monthName, monthOf, MONTHS, shortDate, weekday, weekdayLabels, weekdayName, weekOf, type DateKey, type MonthKey } from '../../lib/dates';
import type { Habit } from '../../data/types';
import { Button, IconButton } from '../../ui/button';
import { cn, tinted, tintVar } from '../../ui/cn';
import { Empty, Fact, Fold, PageHeader, Panel, Ring } from '../../ui/display';
import { MaybeSelect } from '../../ui/forms';
import { HabitIcon } from '../../ui/habitIcons';
import { Tip } from '../../ui/overlay';
import { usePhone } from '../../ui/useMedia';

export default function Habits() {
  const diary = useDiary();
  const [openId, setOpenId] = useState<string | null>(null);
  const openHabit = useRow('habits', openId);
  useEffect(() => {
    document.title = 'Habits \u00b7 DAYBOOK 2027';
  }, []);
  const all = useMemo(() => rows<'habits'>(diary.t.habits).slice().sort((a, b) => a.order - b.order), [diary]);
  const live = all.filter((h) => !isArchived(h, diary.today));
  const resting = live.filter((h) => pausedOn(h, diary.today));
  const archived = all.filter((h) => isArchived(h, diary.today));
  const day = diary.day(diary.today);

  if (!all.length)
    return (
      <>
        <PageHeader title="Habits" lead="Small things, kept most days, quietly change a year." />
        <div className="glass rise">
          <Empty icon={Sprout} title="Begin with one" action={<Button variant="primary" icon={Plus} onClick={() => createNew('habit')}>Begin a habit</Button>}>
            Pick something you could do even on a hard day. You can skip, pause and start again whenever you need to.
          </Empty>
        </div>
      </>
    );

  return (
    <>
      <PageHeader title="Habits" lead="Small things, kept most days. Missing one is part of keeping it.">
        <Button variant="primary" icon={Plus} onClick={() => createNew('habit')}>
          New habit
        </Button>
      </PageHeader>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <Panel title="Today" note={day.habitsDue ? `${day.habitsDone} of ${day.habitsDue} done` : 'Nothing is due today'} i={1}>
          {day.habits.length ? (
            <ul className="-my-1">
              {day.habits.map((h) => (
                <HabitLine key={h.habit.id} on={h} date={day.date} diary={diary} />
              ))}
            </ul>
          ) : (
            <p className="t-label">No habit is planned for today. Enjoy the space.</p>
          )}
          {resting.length > 0 && (
            <p className="t-note mt-4 flex items-center gap-2 border-t pt-3">
              <PauseCircle size={15} aria-hidden /> Paused: {resting.map((h) => h.name).join(', ')}
            </p>
          )}
        </Panel>
        <Summary diary={diary} habits={live} />
      </div>
      <Week diary={diary} habits={live} onOpen={setOpenId} />
      <Month diary={diary} habits={live} />
      {archived.length > 0 && (
        <div className="glass rise mt-5 px-5 py-3.5">
          <Fold
            summary={
              <span className="flex items-center gap-2">
                <Archive size={15} aria-hidden /> {archived.length} archived
              </span>
            }
          >
            <ul>
              {archived.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => setOpenId(h.id)} className="flex w-full items-center gap-3 rounded-lg py-2 text-left transition hover:text-accent" style={tinted(h.color)}>
                    <HabitIcon name={h.icon} size={16} className="tint-ink" /> {h.name}
                  </button>
                </li>
              ))}
            </ul>
          </Fold>
        </div>
      )}
      <HabitSheet habit={openHabit} onClose={() => setOpenId(null)} />
    </>
  );
}

function Summary({ diary, habits }: { diary: Diary; habits: Habit[] }) {
  const { today, settings: s } = diary;
  const { rate, done, scheduled, lead, count } = useMemo(() => {
    let kept = 0;
    let due = 0;
    let best: { habit: Habit; run: number; unit: string } | null = null;
    for (const h of habits) {
      const days = diary.habitDays(h.id);
      const r = habitRate(h, days, addDays(today, -29), today, today, s.habitsCountSkips);
      kept += Math.min(r.done, r.scheduled || r.done);
      due += Math.max(r.scheduled, r.scheduled ? 0 : r.done);
      const run = streakOf(h, days, today, s.weekStart);
      if (run.current > (best?.run ?? 0)) best = { habit: h, run: run.current, unit: run.unit };
    }
    return { rate: due ? kept / due : null, done: kept, scheduled: due, lead: best as { habit: Habit; run: number; unit: string } | null, count: habits.filter((h) => !pausedOn(h, today)).length };
  }, [diary, habits, today, s.habitsCountSkips, s.weekStart]);
  return (
    <Panel title="Consistency" note="The last 30 days, across every habit" i={2}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <Ring value={rate ?? 0} size={118} width={7} tint="sage" label="Habits kept in the last 30 days">
          <span className="t-figure text-[1.7rem]">{rate === null ? '\u2013' : `${Math.round(rate * 100)}%`}</span>
        </Ring>
        <dl className="grid min-w-48 flex-1 grid-cols-2 gap-x-5 gap-y-4">
          <Fact label="Kept" value={done} detail={scheduled ? `of ${scheduled} planned` : 'Nothing planned yet'} />
          <Fact label="Active habits" value={count} detail={count > 6 ? 'Fewer can be stronger' : undefined} />
          <div className="col-span-2">
            <dt className="t-label">Longest run right now</dt>
            <dd className="mt-1 font-serif text-[1.1rem]">{lead ? `${lead.habit.name}, ${lead.run} ${lead.unit}${lead.run === 1 ? '' : 's'}` : 'The next one starts today'}</dd>
          </div>
        </dl>
      </div>
    </Panel>
  );
}

/** Seven days, every habit. Past days can be corrected here. */
function Week({ diary, habits, onOpen }: { diary: Diary; habits: Habit[]; onOpen: (id: string) => void }) {
  const { today, settings: s } = diary;
  const [at, setAt] = useState<DateKey>(today);
  const days = weekOf(at, s.weekStart);
  const inside = days.filter(inYear);
  // a phone gives the whole width to the seven days, with each name on its own line above them
  const phone = usePhone();
  return (
    <Panel
      className="mt-5"
      title="The week"
      note={`${shortDate(inside[0]!)} to ${shortDate(inside.at(-1)!)}`}
      i={3}
      actions={
        <>
          <IconButton icon={ChevronLeft} label="Previous week" disabled={!inYear(addDays(days[0]!, -1))} onClick={() => setAt(addDays(days[0]!, -1))} />
          <Button size="sm" variant="ghost" onClick={() => setAt(today)} disabled={days.includes(today)}>
            This week
          </Button>
          <IconButton icon={ChevronRight} label="Next week" disabled={!inYear(addDays(days[6]!, 1))} onClick={() => setAt(addDays(days[6]!, 1))} />
        </>
      }
    >
      <div className="no-bar -mx-1 overflow-x-auto px-1">
        <table className={cn('w-full border-separate border-spacing-0', phone ? 'table-fixed' : 'min-w-[31rem]')}>
          <thead>
            <tr>
              {!phone && (
                <th className="w-[38%] pb-2 text-left font-normal">
                  <span className="sr-only">Habit</span>
                </th>
              )}
              {days.map((d) => (
                <th key={d} scope="col" className="pb-2 text-center font-normal">
                  <span className="t-note block">{weekdayName(d, 'short')}</span>
                  <span className={cn('t-figure mx-auto grid size-7 place-items-center rounded-full text-[0.86rem]', d === today && 'bg-accent text-on-accent', !inYear(d) && 'opacity-30')}>{dayNumber(d)}</span>
                </th>
              ))}
              {!phone && (
                <th className="pb-2 text-right font-normal">
                  <span className="t-note">Kept</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {habits.map((h) => {
              const logs = diary.habitDays(h.id);
              const done = days.filter((d) => logs?.get(d)?.status === 'done').length;
              const due = isFlexible(h) && h.frequency.kind === 'weekly' ? h.frequency.times : days.filter((d) => inYear(d) && scheduledOn(h, d) && logs?.get(d)?.status !== 'skipped').length;
              const name = (
                <button type="button" onClick={() => onOpen(h.id)} className="flex w-full items-center gap-3 rounded-lg text-left transition hover:text-accent">
                  <HabitIcon name={h.icon} size={17} className="tint-ink shrink-0" />
                  <span className="line-clamp-2 min-w-0 leading-snug">{h.name}</span>
                </button>
              );
              const kept = `${done}/${Math.max(due, done)}`;
              const cells = days.map((d) => {
                const status = logs?.get(d)?.status;
                const planned = scheduledOn(h, d);
                const off = d > today || !inYear(d) || (!planned && !status);
                return (
                  <td key={d} className={cn('text-center', phone ? 'pt-0.5 pb-2' : 'border-t py-1.5')}>
                    <button
                      type="button"
                      disabled={off}
                      aria-label={`${h.name}, ${longDate(d)}: ${status ?? (planned ? 'open' : 'not planned')}`}
                      onClick={() => setHabit(h.id, d, status === 'done' ? 'open' : 'done')}
                      className={cn('mx-auto grid place-items-center rounded-full transition duration-150 enabled:hover:scale-110 enabled:active:scale-95', phone ? 'size-10' : 'size-8', off && 'cursor-default')}
                    >
                      <span
                        className={cn('grid place-items-center rounded-full', phone ? 'size-[26px]' : 'size-[23px]')}
                        style={{ background: status === 'done' ? tintVar(h.color) : 'transparent', boxShadow: status === 'done' ? undefined : planned && d <= today ? 'inset 0 0 0 1.5px color-mix(in oklab, var(--ink) 34%, transparent)' : undefined, color: 'var(--solid)' }}
                      >
                        {status === 'done' ? <Check size={14} strokeWidth={2.6} aria-hidden /> : status === 'skipped' ? <Minus size={13} strokeWidth={2.4} className="text-ink-2" aria-hidden /> : !planned || d > today ? <span className="size-1 rounded-full bg-ink-3/45" /> : null}
                      </span>
                    </button>
                  </td>
                );
              });
              return phone ? (
                <Fragment key={h.id}>
                  <tr style={tinted(h.color)}>
                    <th scope="row" colSpan={7} className="border-t pt-2.5 text-left font-normal">
                      <span className="flex items-center gap-3">
                        <span className="min-w-0 flex-1">{name}</span>
                        <span className="t-figure text-[0.88rem] text-ink-2" aria-label={`${kept} kept`}>
                          {kept}
                        </span>
                      </span>
                    </th>
                  </tr>
                  <tr style={tinted(h.color)}>{cells}</tr>
                </Fragment>
              ) : (
                <tr key={h.id} style={tinted(h.color)}>
                  <th scope="row" className="border-t py-1.5 text-left font-normal">
                    {name}
                  </th>
                  {cells}
                  <td className="t-figure border-t py-1.5 text-right text-[0.88rem] whitespace-nowrap text-ink-2">{kept}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="t-note mt-3">A dash is a skipped day. Skips are counted {s.habitsCountSkips ? 'as planned days' : 'as rest, not as misses'}.</p>
    </Panel>
  );
}

const SHADES = [0, 24, 46, 70, 100];
/** A month of days, each as deep as the share of habits kept. */
function Month({ diary, habits }: { diary: Diary; habits: Habit[] }) {
  const { today, settings: s } = diary;
  const [month, setMonth] = useState<MonthKey>(monthOf(today));
  const [only, setOnly] = useState<string | null>(null);
  const habit = habits.find((h) => h.id === only) ?? null;
  const days = monthDays(month);
  const lead = (weekday(days[0]!) - s.weekStart + 7) % 7;
  const tint = habit?.color ?? 'sage';
  const cells = days.map((d) => {
    if (d > today) return { d, value: null as number | null, say: 'still ahead' };
    if (habit) {
      const status = diary.habitDays(habit.id)?.get(d)?.status;
      return { d, value: status === 'done' ? 1 : status === 'skipped' ? 0.3 : scheduledOn(habit, d) ? 0 : null, say: status ?? (scheduledOn(habit, d) ? 'not marked' : 'not planned') };
    }
    const on = diary.day(d);
    return { d, value: on.habitsDue ? on.habitsDone / on.habitsDue : null, say: on.habitsDue ? `${on.habitsDone} of ${on.habitsDue} kept` : 'nothing planned' };
  });
  const kept = cells.filter((c) => c.value !== null && (c.d !== today || c.value > 0));
  const average = kept.length ? kept.reduce((n, c) => n + (c.value === 0.3 && habit ? 0 : c.value!), 0) / kept.length : null;
  const level = (v: number) => (v <= 0 ? 0 : v < 0.34 ? 1 : v < 0.67 ? 2 : v < 1 ? 3 : 4);
  const fill = (l: number) => (l ? `color-mix(in oklab, ${tintVar(tint)} ${SHADES[l]}%, transparent)` : 'var(--well-2)');
  return (
    <Panel
      className="mt-5"
      title={monthName(month)}
      note={average === null ? 'Nothing recorded this month yet' : `${Math.round(average * 100)}% kept on the days that had something planned`}
      i={4}
      actions={
        <>
          <MaybeSelect value={only} onChange={setOnly} options={habits.map((h) => ({ id: h.id, label: h.name, tint: h.color }))} none="All habits" label="Which habit" size="sm" className="!w-44" />
          <IconButton icon={ChevronLeft} label="Previous month" disabled={month === MONTHS[0]} onClick={() => setMonth(addMonths(month, -1))} />
          <IconButton icon={ChevronRight} label="Next month" disabled={month === MONTHS[11]} onClick={() => setMonth(addMonths(month, 1))} />
        </>
      }
    >
      <div className="mx-auto grid max-w-[46rem] grid-cols-7 gap-1.5 sm:gap-2">
        {weekdayLabels(s.weekStart).map((d) => (
          <span key={d} className="t-note text-center">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={i} />
        ))}
        {cells.map(({ d, value, say }) => {
          const l = value === null ? 0 : level(value);
          return (
            <Tip key={d} label={`${longDate(d)}: ${say}`}>
              <span
                tabIndex={0}
                role="img"
                aria-label={`${longDate(d)}: ${say}`}
                className={cn('t-figure grid h-11 place-items-center rounded-[10px] text-[0.84rem] sm:h-12', value === null && 'text-ink-3', d === today && 'ring-2 ring-accent ring-offset-2 ring-offset-transparent')}
                style={{ background: value === null ? 'transparent' : fill(l), boxShadow: value === null ? 'inset 0 0 0 1px var(--line)' : undefined, color: l >= 4 ? 'var(--solid)' : undefined }}
              >
                {dayNumber(d)}
              </span>
            </Tip>
          );
        })}
      </div>
      <p className="t-note mt-4 flex items-center justify-center gap-2">
        Fewer
        {SHADES.map((_, i) => (
          <span key={i} className="size-3.5 rounded-[4px]" style={{ background: fill(i) }} />
        ))}
        All kept
      </p>
    </Panel>
  );
}
