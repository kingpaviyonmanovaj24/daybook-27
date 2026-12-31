/**
 * Every record DAYBOOK keeps. Types are inferred from these schemas; the schemas themselves are
 * only loaded when a backup is restored, so they cost nothing during ordinary use.
 */
import { z } from 'zod';

const id = z.string().min(1).max(120);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const month = z.string().regex(/^\d{4}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const text = z.string().max(20_000);
const label = z.string().max(400);
const base = { id, createdAt: z.string(), updatedAt: z.string() };

export const recurrence = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(366),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  until: day.optional(),
});
const step = z.object({ id, text: label, done: z.boolean() });
const link = z.object({ id, title: label, url: label });

export const category = z.enum(['personal', 'college', 'placement', 'health', 'learning', 'projects', 'exercise', 'other']);
export const priority = z.enum(['low', 'medium', 'high', 'urgent']);
export const mood = z.enum(['amazing', 'happy', 'calm', 'neutral', 'tired', 'stressed', 'sad']);
export const goalArea = z.enum(['career', 'academics', 'health', 'personal', 'financial', 'skills', 'relationships', 'experiences']);
export const horizon = z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly']);

export const schemas = {
  user_settings: z.object({
    ...base,
    name: label,
    about: label,
    avatarId: id.nullable(),
    onboarded: z.boolean(),
    timeZone: label,
    theme: z.enum(['auto', 'dawn', 'morning', 'afternoon', 'evening', 'night', 'midnight']),
    accent: z.enum(['auto', 'sage', 'blue', 'amber', 'clay', 'rose']),
    fonts: z.enum(['lora', 'playfair']),
    weekStart: z.union([z.literal(0), z.literal(1)]),
    timeFormat: z.enum(['12h', '24h']),
    sounds: z.boolean(),
    calm: z.boolean(),
    /** Steps over to the mountain when something finished moves the climber. */
    showClimb: z.boolean(),
    browserNotifications: z.boolean(),
    waterTarget: z.number().int().min(100).max(10_000).nullable(),
    waterSizes: z.array(z.number().int().min(10).max(5000)).max(6),
    sleepTarget: z.number().int().min(60).max(960),
    bedtime: time,
    wakeTime: time,
    focusTarget: z.number().int().min(5).max(1440),
    studyTarget: z.number().int().min(5).max(1440),
    weeklyStudyTarget: z.number().int().min(0).max(10_000),
    weeklyProblemTarget: z.number().int().min(0).max(1000),
    /** Off, a skipped habit still counts as planned. On, it is rest and leaves the percentages alone. */
    skipsAreRest: z.boolean(),
    journalStart: z.enum(['free', 'guided']),
    journalLines: z.boolean(),
    hidePreviews: z.boolean(),
    /** The person's own mail script: where it is, and the key it asks for. */
    mail: z.object({ url: label, key: label }).nullable(),
    /** `forgotten` is when someone asked for the lock to come off without its passphrase. */
    journalLock: z.object({ salt: label, hash: label, forgotten: z.string().nullable().optional() }).nullable(),
    wellness: z.array(z.object({ id, label })).max(20),
    nudges: z.object({
      water: z.object({ on: z.boolean(), every: z.number().int().min(15).max(720), from: time, to: time }),
      bedtime: z.object({ on: z.boolean(), time }),
      wake: z.object({ on: z.boolean(), time }),
      journal: z.object({ on: z.boolean(), time }),
      wrapUp: z.object({ on: z.boolean(), time }),
      /** Before a task with a time, unless it carries a reminder of its own. */
      tasks: z.object({ on: z.boolean(), lead: z.number().int().min(0).max(240) }),
      /** After its time has passed. */
      overdue: z.object({ on: z.boolean(), after: z.number().int().min(0).max(240) }),
    }),
    score: z.object({
      weights: z.object({
        tasks: z.number().min(0).max(100),
        habits: z.number().min(0).max(100),
        focus: z.number().min(0).max(100),
        health: z.number().min(0).max(100),
        placement: z.number().min(0).max(100),
        journal: z.number().min(0).max(100),
      }),
      levels: z.tuple([z.number(), z.number(), z.number()]),
    }),
    pomodoro: z.object({
      focus: z.number().int().min(1).max(240),
      short: z.number().int().min(1).max(60),
      long: z.number().int().min(1).max(120),
      cycle: z.number().int().min(2).max(12),
      autoBreak: z.boolean(),
    }),
    resume: z.object({
      status: z.enum(['not-started', 'drafting', 'reviewed', 'ready']),
      url: label,
      notes: text,
      checklist: z.array(step),
      updatedOn: day.nullable(),
    }),
    lastBackup: z.string().nullable(),
  }),

  tasks: z.object({
    ...base,
    title: label,
    description: text,
    notes: text,
    category,
    priority,
    date: day,
    start: time.nullable(),
    end: time.nullable(),
    done: z.boolean(),
    completedAt: z.string().nullable(),
    repeat: recurrence.nullable(),
    remind: z.number().int().min(0).max(20_160).nullable(),
    goalId: id.nullable(),
    milestoneId: id.nullable(),
    projectId: id.nullable(),
    order: z.number(),
    /** When someone chose to skip it. Nothing is ever skipped by itself. */
    skippedAt: z.string().nullable().default(null),
    /** The days it was planned for before, oldest first. The first is its original date. */
    moves: z.array(z.object({ date: day, start: time.nullable(), at: z.string() })).default([]),
  }),
  /** What happened to one day of a repeating task. `skipped` means it was taken off that day, `skippedAt` that it was skipped. */
  task_occurrences: z.object({ ...base, taskId: id, date: day, done: z.boolean(), completedAt: z.string().nullable(), skipped: z.boolean(), skippedAt: z.string().nullable().default(null) }),

  reminders: z.object({
    ...base,
    title: label,
    notes: text,
    date: day,
    time,
    repeat: recurrence.nullable(),
    /** repeats within the day, e.g. every 90 minutes until `untilTime` */
    everyMinutes: z.number().int().min(5).max(720).nullable(),
    untilTime: time.nullable(),
    priority,
    active: z.boolean(),
  }),
  reminder_log: z.object({
    ...base,
    source: z.enum(['reminder', 'task', 'event', 'habit', 'water', 'bedtime', 'wake', 'journal', 'wrapUp', 'focus', 'overdue', 'month']),
    sourceId: id,
    title: label,
    body: label,
    due: stamp,
    status: z.enum(['due', 'snoozed', 'done', 'dismissed', 'missed']),
    snoozedUntil: stamp.nullable(),
    priority,
    link: label.nullable(),
  }),

  calendar_events: z.object({
    ...base,
    title: label,
    kind: z.enum(['event', 'birthday', 'important', 'deadline']),
    category,
    date: day,
    endDate: day.nullable(),
    start: time.nullable(),
    end: time.nullable(),
    location: label,
    notes: text,
    repeat: recurrence.nullable(),
    except: z.array(day),
    remind: z.number().int().min(0).max(20_160).nullable(),
    done: z.boolean(),
  }),

  goals: z.object({
    ...base,
    title: label,
    description: text,
    area: goalArea,
    horizon,
    startDate: day,
    targetDate: day,
    priority,
    status: z.enum(['active', 'paused', 'completed', 'archived']),
    completedOn: day.nullable(),
    notes: text,
    habitIds: z.array(id),
    cover: label,
    coverId: id.nullable(),
    order: z.number(),
  }),
  goal_milestones: z.object({
    ...base,
    goalId: id,
    title: label,
    dueDate: day.nullable(),
    done: z.boolean(),
    completedOn: day.nullable(),
    steps: z.array(step),
    order: z.number(),
  }),

  habits: z.object({
    ...base,
    name: label,
    icon: label,
    color: z.enum(['sage', 'blue', 'amber', 'clay', 'rose', 'stone']),
    frequency: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('daily') }),
      z.object({ kind: z.literal('weekdays'), days: z.array(z.number().int().min(0).max(6)).min(1) }),
      z.object({ kind: z.literal('weekly'), times: z.number().int().min(1).max(7) }),
    ]),
    startDate: day,
    targetDays: z.number().int().min(1).max(366).nullable(),
    remindAt: time.nullable(),
    pauses: z.array(z.object({ from: day, to: day.nullable() })),
    archivedOn: day.nullable(),
    notes: text,
    order: z.number(),
  }),
  habit_logs: z.object({ ...base, habitId: id, date: day, status: z.enum(['done', 'skipped']) }),

  water_logs: z.object({ ...base, date: day, time, ml: z.number().int().min(1).max(10_000) }),
  sleep_logs: z.object({
    ...base,
    date: day,
    bedtime: stamp,
    wake: stamp,
    minutes: z.number().int().min(1).max(1440),
    /** 0 when the night was not rated. */
    quality: z.number().int().min(0).max(5),
    notes: text,
  }),
  exercise_logs: z.object({
    ...base,
    date: day,
    type: z.enum(['walking', 'running', 'gym', 'cycling', 'yoga', 'stretching', 'other']),
    minutes: z.number().int().min(1).max(1440),
    km: z.number().min(0).max(1000).nullable(),
    notes: text,
  }),
  mood_logs: z.object({ ...base, date: day, mood, note: text }),
  /** The page for one day: its highlight, wellness ticks, and how it should be read later. */
  day_notes: z.object({
    ...base,
    date: day,
    important: label,
    mainGoal: label,
    improve: label,
    lookForward: label,
    wellness: z.array(id),
    healthNote: text,
    rest: z.boolean(),
    milestone: label,
    /** What was already celebrated on this day, so that it happens once. */
    cheered: z.array(label).default([]),
  }),

  journal_entries: z.object({
    ...base,
    date: day,
    type: z.enum(['daily', 'weekly', 'monthly', 'memory', 'milestone', 'note']),
    title: label,
    html: z.string().max(2_000_000),
    text: z.string().max(1_000_000),
    words: z.number().int().min(0),
    tags: z.array(label),
    mood: mood.nullable(),
    location: label,
    coverId: id.nullable(),
    favorite: z.boolean(),
    draft: z.boolean(),
  }),
  /** Photos keep their bytes in a separate store; this is only what describes them. */
  journal_media: z.object({ ...base, name: label, type: label, size: z.number(), width: z.number(), height: z.number() }),
  memories: z.object({
    ...base,
    kind: z.enum(['memory', 'photo', 'achievement', 'moment', 'milestone', 'quote']),
    title: label,
    text,
    date: day,
    mediaId: id.nullable(),
    entryId: id.nullable(),
  }),

  vision_board_items: z.object({
    ...base,
    kind: z.enum(['image', 'quote', 'goal', 'destination', 'career', 'milestone']),
    area: z.enum(['career', 'health', 'lifestyle', 'travel', 'growth', 'experiences']),
    title: label,
    text,
    mediaId: id.nullable(),
    goalId: id.nullable(),
    paper: z.enum(['ivory', 'sage', 'blue', 'amber', 'ink']),
    x: z.number(),
    y: z.number(),
    w: z.number().min(60).max(1600),
    h: z.number().min(40).max(1600),
    tilt: z.number().min(-30).max(30),
    z: z.number(),
  }),

  focus_sessions: z.object({
    ...base,
    date: day,
    startedAt: stamp,
    endedAt: stamp,
    mode: z.enum(['focus', 'short', 'long']),
    planned: z.number().min(0),
    minutes: z.number().min(0).max(1440),
    complete: z.boolean(),
    linkType: z.enum(['none', 'task', 'goal', 'placement', 'study', 'project']),
    linkId: id.nullable(),
    label,
  }),
  stopwatch_sessions: z.object({ ...base, date: day, startedAt: stamp, ms: z.number().min(0), laps: z.array(z.number()), label, countsAsFocus: z.boolean() }),

  placement_topics: z.object({
    ...base,
    track: z.enum(['dsa', 'language', 'core', 'ai']),
    name: label,
    status: z.enum(['new', 'learning', 'practising', 'revising', 'solid']),
    confidence: z.number().int().min(0).max(5),
    checklist: z.array(step),
    reviseOn: day.nullable(),
    revisedOn: day.nullable(),
    notes: text,
    resources: z.array(link),
    projectIds: z.array(id),
    custom: z.boolean(),
    order: z.number(),
    completedOn: day.nullable().default(null),
  }),
  placement_problems: z.object({
    ...base,
    topicId: id,
    title: label,
    source: label,
    difficulty: z.enum(['easy', 'medium', 'hard']),
    status: z.enum(['attempted', 'solved']),
    revision: z.enum(['none', 'due', 'revised']),
    date: day,
    url: label,
    notes: text,
  }),
  placement_study_sessions: z.object({
    ...base,
    date: day,
    start: time.nullable(),
    title: label,
    subject: z.enum(['dsa', 'language', 'core', 'ai', 'projects', 'interview', 'aptitude', 'resume']),
    topicId: id.nullable(),
    planned: z.number().int().min(5).max(1440),
    actual: z.number().int().min(0).max(1440),
    done: z.boolean(),
    notes: text,
  }),
  projects: z.object({
    ...base,
    name: label,
    problem: text,
    tech: z.array(label),
    status: z.enum(['idea', 'building', 'testing', 'live', 'paused']),
    github: label,
    live: label,
    docs: text,
    steps: z.array(step),
    completedOn: day.nullable(),
    order: z.number(),
  }),
  interview_questions: z.object({
    ...base,
    kind: z.enum(['technical', 'hr']),
    topic: label,
    question: text,
    answer: text,
    status: z.enum(['to-prepare', 'drafted', 'ready']),
  }),
  mock_interviews: z.object({
    ...base,
    date: day,
    kind: z.enum(['technical', 'hr', 'aptitude', 'design', 'group']),
    withWhom: label,
    ratings: z.object({
      knowledge: z.number().int().min(1).max(5),
      problemSolving: z.number().int().min(1).max(5),
      communication: z.number().int().min(1).max(5),
      confidence: z.number().int().min(1).max(5),
    }),
    feedback: text,
    weakAreas: z.array(label),
    plan: text,
  }),

  review_entries: z.object({
    ...base,
    period: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    key: label,
    answers: z.record(z.string(), text),
    rating: z.number().int().min(0).max(5),
  }),
  monthly_plans: z.object({
    ...base,
    month,
    theme: label,
    intention: text,
    priorities: z.array(label),
    achievements: text,
    challenges: text,
    lessons: text,
    keepHabits: z.array(id),
    dropHabits: z.array(id),
    dates: text,
    habitTarget: label,
    learningTarget: label,
    healthTarget: label,
    placementTarget: label,
    personal: text,
    opened: z.boolean(),
  }),
  /** One for each day that is over. Its tasks are kept as they stood; everything else is read from the records. */
  daily_reports: z.object({
    ...base,
    date: day,
    /** The target that applied on that day. */
    waterTarget: z.number().int().min(100).max(10_000).nullable(),
    tasks: z.array(z.object({ key: id, taskId: id, title: label, start: time.nullable(), status: z.enum(['completed', 'overdue', 'skipped']) })),
    /** Unfinished tasks someone chose to leave in that day's history. */
    kept: z.array(id),
    /** When the morning note about it was answered. */
    seen: z.string().nullable(),
  }),
  /** One for each month that is over, as it stood when it was written. */
  monthly_reviews: z.object({ ...base, month, stats: z.record(z.string(), z.unknown()), seen: z.string().nullable() }),
  achievements: z.object({
    ...base,
    kind: z.enum(['achievement', 'skill', 'book', 'personal', 'lesson', 'memorable']),
    title: label,
    note: text,
    date: day,
  }),
} as const;

export type TableName = keyof typeof schemas;
export type Row<T extends TableName> = z.infer<(typeof schemas)[T]>;
export const TABLES = Object.keys(schemas) as TableName[];
