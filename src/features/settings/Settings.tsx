import { Bell, Keyboard } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Devices } from './Devices';
import { Keep } from './Keep';
import { Lock } from './Lock';
import { Look } from './Look';
import { Row } from './parts';
import { openShortcuts } from '../../app/Shell';
import { Avatar } from '../../app/Sidebar';
import { refreshLength } from '../focus/timer';
import { WaterTargetForm } from '../health/WaterTarget';
import { WellnessEditor } from '../health/Wellness';
import { MailRow } from '../reminders/MailRow';
import { NotifyRow } from '../reminders/NotifyRow';
import { Nudge, TaskNudges, WaterNudge } from '../reminders/nudges';
import { ScoreEditor } from '../year/ScoreEditor';
import { saveSettings, settings, useSettings } from '../../data/store';
import type { Settings as Preferences } from '../../data/types';
import { chime, notify, primeAudio } from '../../lib/alerts';
import { useClock } from '../../lib/clock';
import { allZones, deviceZone, findZone, mayBecomeZone, zoneLabel, zoneTitle } from '../../lib/zones';
import { clockTime, duration, hours, longDate } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Fold, PageHeader, Panel } from '../../ui/display';
import { Field, Input, NumberInput, Segmented, Stepper, Switch, TimeInput, useDraft } from '../../ui/forms';
import { PhotoButton } from '../../ui/photo';

const PARTS = [
  { id: 'you', label: 'You' },
  { id: 'look', label: 'Look' },
  { id: 'time', label: 'Time and dates' },
  { id: 'reminders', label: 'Reminders' },
  { id: 'targets', label: 'Targets' },
  { id: 'habits', label: 'Habits and focus' },
  { id: 'journal', label: 'Journal and privacy' },
  { id: 'score', label: 'Activity score' },
  { id: 'devices', label: 'Google Drive' },
  { id: 'diary', label: 'Storage' },
] as const;

export default function Settings() {
  const { hash } = useLocation();
  const [here, setHere] = useState<string>(PARTS[0].id);
  useEffect(() => {
    document.title = 'Settings \u00b7 DAYBOOK 2027';
  }, []);
  useEffect(() => {
    const id = hash.slice(1);
    if (!id) return;
    // the panels above may still be settling, so go there once they have a height
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const watch = new IntersectionObserver(
      (list) => {
        for (const e of list) seen.set(e.target.id, e.isIntersecting);
        const first = PARTS.find((p) => seen.get(p.id));
        if (first) setHere(first.id);
      },
      { rootMargin: '-18% 0px -62% 0px' },
    );
    for (const p of PARTS) {
      const el = document.getElementById(p.id);
      if (el) watch.observe(el);
    }
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <PageHeader title="Settings" lead="Make it yours. Everything saves as you change it." />
      <nav aria-label="Settings" className="glass rise mb-5 p-3 lg:hidden">
        <ul className="flex flex-wrap gap-1.5">
          {PARTS.map((p) => (
            <li key={p.id}>
              <Link to={`#${p.id}`} replace state={{ stay: true }} className="flex h-9 items-center rounded-full border px-3.5 text-[0.86rem] text-ink-2 transition hover:text-ink">
                {p.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid items-start gap-5 lg:grid-cols-[11.5rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="glass rise sticky top-5 p-2 max-lg:hidden">
          <ul>
            {PARTS.map((p) => (
              <li key={p.id}>
                <Link to={`#${p.id}`} replace state={{ stay: true }} aria-current={here === p.id ? 'true' : undefined} className={cn('block rounded-[10px] px-3 py-2 text-[0.9rem] transition-colors', here === p.id ? 'bg-well-2 text-ink' : 'text-ink-2 hover:bg-well hover:text-ink')}>
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid min-w-0 gap-5 [&>*]:min-w-0 [&>*]:scroll-mt-5">
          <You />
          <Look i={2} />
          <Time />
          <Reminders />
          <Targets />
          <Habits />
          <Journal />
          <ScoreEditor i={5} />
          <Devices i={5} />
          <Keep i={5} />
          <About />
        </div>
      </div>
    </>
  );
}

function You() {
  const s = useSettings();
  const [name, setName, keepName] = useDraft(s.name, (v) => saveSettings({ name: v.trim().slice(0, 60) }));
  const [about, setAbout, keepAbout] = useDraft(s.about, (v) => saveSettings({ about: v.trim().slice(0, 160) }));
  return (
    <Panel id="you" i={1} title="You">
      <div className="flex flex-wrap items-start gap-x-7 gap-y-5">
        <div className="flex flex-col items-center gap-2.5">
          <Avatar name={s.name} id={s.avatarId} size={92} />
          <div className="flex gap-1">
            <PhotoButton onPhoto={(p) => saveSettings({ avatarId: p.id })} className="rounded-md px-2 py-1 text-[0.84rem] text-ink-2 transition hover:bg-well hover:text-ink">
              {s.avatarId ? 'Change' : 'Add a photo'}
            </PhotoButton>
            {s.avatarId && (
              <button type="button" onClick={() => saveSettings({ avatarId: null })} className="rounded-md px-2 py-1 text-[0.84rem] text-ink-2 transition hover:bg-well hover:text-ink">
                Remove
              </button>
            )}
          </div>
        </div>
        <div className="grid min-w-0 flex-[1_1_16rem] gap-4">
          <Field label="Display name" hint="Used in greetings. The first word is enough.">
            <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={keepName} placeholder="Your name" />
          </Field>
          <Field label="The person I want to become" optional>
            <Input value={about} maxLength={160} onChange={(e) => setAbout(e.target.value)} onBlur={keepAbout} placeholder="In one line, for the days you forget" />
          </Field>
        </div>
      </div>
    </Panel>
  );
}

function Time() {
  const s = useSettings();
  const now = useClock((c) => c.time);
  const day = useClock((c) => c.real);
  const zones = useMemo(allZones, []);
  const auto = s.timeZone === 'auto';
  const [text, setText] = useState(auto ? '' : zoneLabel(s.timeZone));
  return (
    <Panel id="time" i={3} title="Time and dates" note="The diary always holds 2027, from January 1 to December 31.">
      <Row
        label="Follow this device’s time zone"
        about={
          <>
            It is <span className="font-mono">{clockTime(now, s.timeFormat)}</span> on {longDate(day)}, {zoneTitle(auto ? deviceZone() : s.timeZone)}.
          </>
        }
        below={
          !auto && (
            <Field label="Time zone" className="mt-3 max-w-sm" hint="A city is enough, such as Kolkata or London." error={mayBecomeZone(text, zones) ? null : 'That place is not in the list. Try the nearest large city.'}>
              <Input
                list="zones"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  const z = findZone(e.target.value, zones);
                  if (z) saveSettings({ timeZone: z });
                }}
                onBlur={() => setText(zoneLabel(settings().timeZone))}
              />
              <datalist id="zones">
                {zones.map((z) => (
                  <option key={z} value={zoneLabel(z)} />
                ))}
              </datalist>
            </Field>
          )
        }
      >
        <Switch
          checked={auto}
          onChange={(v) => {
            const here = deviceZone();
            saveSettings({ timeZone: v ? 'auto' : (findZone(here, zones) ?? here) });
            setText(v ? '' : zoneLabel(here));
          }}
          label="Follow this device’s time zone"
        />
      </Row>
      <Row label="The week starts on">
        <Segmented value={String(s.weekStart)} onChange={(v) => saveSettings({ weekStart: v === '1' ? 1 : 0 })} label="First day of the week" options={[{ id: '0', label: 'Sunday' }, { id: '1', label: 'Monday' }]} />
      </Row>
      <Row label="Clock">
        <Segmented value={s.timeFormat} onChange={(timeFormat) => saveSettings({ timeFormat })} label="Clock" options={[{ id: '12h', label: '6:30 PM' }, { id: '24h', label: '18:30' }]} />
      </Row>
    </Panel>
  );
}

function Reminders() {
  const s = useSettings();
  const [heard, setHeard] = useState(false);
  return (
    <Panel id="reminders" i={4} title="Reminders" note="Dates and habits carry their own reminders. These are for tasks and the rhythm of the day.">
      <NotifyRow className="border-b pb-3.5" />
      <MailRow className="border-b py-3.5" />
      <Row label="Sounds" about="A soft bell when a reminder is due or a focus session ends." className="!pt-3.5">
        <Button
          size="sm"
          variant="ghost"
          icon={Bell}
          disabled={!s.sounds}
          onClick={() => {
            primeAudio();
            chime('nudge');
            void notify('A quiet word from Daybook', 'This is how a reminder will look.', 'daybook-try');
            setHeard(true);
          }}
        >
          {heard ? 'Once more' : 'Try it'}
        </Button>
        <Switch checked={s.sounds} onChange={(sounds) => saveSettings({ sounds })} label="Sounds" />
      </Row>
      <div className="pt-2">
        <TaskNudges className="mb-1.5 border-b pb-1.5" />
        <Nudge id="wake" />
        <Nudge id="wrapUp" />
        <Nudge id="journal" />
        <Nudge id="bedtime" />
        <WaterNudge className="border-t pt-1.5" />
      </div>
    </Panel>
  );
}

function Targets() {
  const s = useSettings();
  return (
    <Panel id="targets" i={5} title="Targets" note="Yours to set and to change. They only decide how full a bar looks.">
      <Row label="Water each day" about="The same target as on the Health page. Changing it here changes it everywhere.">
        <WaterTargetForm key={s.waterTarget} className="max-w-[20rem]" />
      </Row>
      <Row label="One-tap glasses" about="The amounts on the water buttons.">
        <div className="flex gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-3">
          {s.waterSizes.map((n, i) => (
            <NumberInput key={i} value={n} onChange={(v) => v >= 10 && saveSettings({ waterSizes: settings().waterSizes.map((x, k) => (k === i ? Math.round(v) : x)) })} min={10} max={3000} step={50} suffix="ml" label={`Glass ${i + 1}`} className="!w-full sm:!w-26" />
          ))}
        </div>
      </Row>
      <Row label="Sleep each night">
        <Stepper value={s.sleepTarget} onChange={(sleepTarget) => saveSettings({ sleepTarget })} min={240} max={720} step={15} format={duration} label="Sleep each night" />
      </Row>
      <Row label="Usual night" about="Fills in the sleep form and draws the two lines on the sleep chart.">
        <TimeInput value={s.bedtime} onChange={(t) => t && saveSettings({ bedtime: t })} aria-label="Usual bedtime" className="!w-32" />
        <span className="t-note">to</span>
        <TimeInput value={s.wakeTime} onChange={(t) => t && saveSettings({ wakeTime: t })} aria-label="Usual time to wake" className="!w-32" />
      </Row>
      <Row label="Focus each day">
        <Stepper value={s.focusTarget} onChange={(focusTarget) => saveSettings({ focusTarget })} min={15} max={720} step={15} format={duration} label="Focus each day" />
      </Row>
      <Row label="Placement study each day">
        <Stepper value={s.studyTarget} onChange={(studyTarget) => saveSettings({ studyTarget })} min={15} max={720} step={15} format={duration} label="Placement study each day" />
      </Row>
      <Row label="Placement study each week">
        <Stepper value={s.weeklyStudyTarget} onChange={(weeklyStudyTarget) => saveSettings({ weeklyStudyTarget })} min={60} max={4200} step={60} format={(n) => `${hours(n)}h`} label="Placement study each week" />
      </Row>
      <Row label="Problems solved each week">
        <Stepper value={s.weeklyProblemTarget} onChange={(weeklyProblemTarget) => saveSettings({ weeklyProblemTarget })} min={1} max={100} label="Problems solved each week" />
      </Row>
    </Panel>
  );
}

function Habits() {
  const s = useSettings();
  const p = s.pomodoro;
  const change = (c: Partial<Preferences['pomodoro']>) => {
    saveSettings({ pomodoro: { ...settings().pomodoro, ...c } });
    refreshLength();
  };
  const minutes = (n: number) => `${n} min`;
  return (
    <Panel id="habits" i={5} title="Habits and focus">
      <Row label="Treat skipped habits as rest" about="Off, a skipped habit still counts as planned, so the percentage is completed out of scheduled. On, a skip leaves the percentages alone.">
        <Switch checked={s.skipsAreRest} onChange={(skipsAreRest) => saveSettings({ skipsAreRest })} label="Treat skipped habits as rest" />
      </Row>
      <Row label="Focus session">
        <Stepper value={p.focus} onChange={(focus) => change({ focus })} min={5} max={180} step={5} format={minutes} label="Focus session" />
      </Row>
      <Row label="Short break">
        <Stepper value={p.short} onChange={(short) => change({ short })} min={1} max={60} format={minutes} label="Short break" />
      </Row>
      <Row label="Long break" about={`After every ${p.cycle} sessions.`}>
        <Stepper value={p.long} onChange={(long) => change({ long })} min={5} max={120} step={5} format={minutes} label="Long break" />
        <Stepper value={p.cycle} onChange={(cycle) => change({ cycle })} min={2} max={12} format={(n) => `every ${n}`} label="Sessions before a long break" />
      </Row>
      <Row label="Start breaks by themselves">
        <Switch checked={p.autoBreak} onChange={(autoBreak) => change({ autoBreak })} label="Start breaks by themselves" />
      </Row>
      <div className="pt-3.5">
        <p>Wellness list</p>
        <p className="t-note mt-0.5 mb-2">The small things you tick on the Health page. They are for you, and never count against a day.</p>
        <WellnessEditor />
      </div>
    </Panel>
  );
}

function Journal() {
  const s = useSettings();
  return (
    <Panel id="journal" i={5} title="Journal and privacy">
      <Row label="A new page begins" about="Guided pages open with a few questions. The ones you leave unanswered are taken out when you finish.">
        <Segmented value={s.journalStart} onChange={(journalStart) => saveSettings({ journalStart })} label="A new page begins" options={[{ id: 'free', label: 'Blank' }, { id: 'guided', label: 'With questions' }]} />
      </Row>
      <Row label="Ruled paper">
        <Switch checked={s.journalLines} onChange={(journalLines) => saveSettings({ journalLines })} label="Ruled paper" />
      </Row>
      <Row label="Hide the words in lists" about="Titles and dates stay. The first lines of a page are covered until you open it.">
        <Switch checked={s.hidePreviews} onChange={(hidePreviews) => saveSettings({ hidePreviews })} label="Hide the words in lists" />
      </Row>
      <Lock />
    </Panel>
  );
}

function About() {
  return (
    <div className="glass rise px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-serif italic">Every day is a small step towards the person I want to become.</p>
          <p className="t-note mt-0.5">DAYBOOK 2027, version 1.6.1</p>
          <p className="t-note mt-1">
            <a href="./about.html" className="underline underline-offset-4">About Daybook</a> <span aria-hidden>·</span> <a href="./privacy.html" className="underline underline-offset-4">Privacy policy</a>
          </p>
        </div>
        <Button size="sm" icon={Keyboard} onClick={openShortcuts} className="max-lg:hidden">
          Keyboard shortcuts
        </Button>
      </div>
      <div className="mt-2">
        <Fold summary="What Daybook does with your data">
          <div className="t-label max-w-prose space-y-2 py-2 leading-relaxed">
            <p>Everything is stored in this browser’s own database, and it is read from there. The app has no analytics. Without a Google account it asks nothing of the internet once it has loaded.</p>
            <p>If you turn on reminders in your Gmail, the titles and times of the coming three weeks’ reminders go to the script in your own Google account, and nowhere else.</p>
            <p>If you sign in with Google, a copy is kept in your own Google Drive, in a hidden folder that only Daybook can open, so that your other devices can follow. It travels straight between this browser and Google. The journal’s passphrase stays on this device.</p>
            <p>Private windows forget the diary when they close. Another browser or another person’s profile on this device has its own, separate diary.</p>
            <p>Without signing in, a backup saved here and restored there moves the diary to another device.</p>
          </div>
        </Fold>
      </div>
    </div>
  );
}
