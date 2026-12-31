import type { Category, Goal, GoalArea, Horizon, Mood, Phase, Priority, Tint, Topic, StudySession, Project, ExerciseLog, JournalEntry, VisionItem, CalendarEvent, MockInterview, Memory, Achievement } from './types';

type Named<T extends string> = { id: T; label: string };
const lookup = <T extends string, V extends Named<T>>(list: readonly V[]) => Object.fromEntries(list.map((i) => [i.id, i])) as Record<T, V>;

export const CATEGORIES: readonly (Named<Category> & { tint: Tint })[] = [
  { id: 'personal', label: 'Personal', tint: 'rose' },
  { id: 'college', label: 'College', tint: 'blue' },
  { id: 'placement', label: 'Placement preparation', tint: 'amber' },
  { id: 'health', label: 'Health', tint: 'sage' },
  { id: 'learning', label: 'Learning', tint: 'blue' },
  { id: 'projects', label: 'Projects', tint: 'clay' },
  { id: 'exercise', label: 'Exercise', tint: 'sage' },
  { id: 'other', label: 'Other', tint: 'stone' },
];
export const CATEGORY = lookup<Category, (typeof CATEGORIES)[number]>(CATEGORIES);

export const PRIORITIES: readonly (Named<Priority> & { rank: number })[] = [
  { id: 'low', label: 'Low', rank: 0 },
  { id: 'medium', label: 'Medium', rank: 1 },
  { id: 'high', label: 'High', rank: 2 },
  { id: 'urgent', label: 'Urgent', rank: 3 },
];
export const PRIORITY = lookup<Priority, (typeof PRIORITIES)[number]>(PRIORITIES);

/** Moods run from bright to heavy; `level` only orders them, it does not grade them. */
export const MOODS: readonly (Named<Mood> & { level: number; tint: string })[] = [
  { id: 'amazing', label: 'Amazing', level: 6, tint: 'var(--mood-amazing)' },
  { id: 'happy', label: 'Happy', level: 5, tint: 'var(--mood-happy)' },
  { id: 'calm', label: 'Calm', level: 4, tint: 'var(--mood-calm)' },
  { id: 'neutral', label: 'Neutral', level: 3, tint: 'var(--mood-neutral)' },
  { id: 'tired', label: 'Tired', level: 2, tint: 'var(--mood-tired)' },
  { id: 'stressed', label: 'Stressed', level: 1, tint: 'var(--mood-stressed)' },
  { id: 'sad', label: 'Sad', level: 0, tint: 'var(--mood-sad)' },
];
export const MOOD = lookup<Mood, (typeof MOODS)[number]>(MOODS);

export const GOAL_AREAS: readonly (Named<GoalArea> & { cover: string })[] = [
  { id: 'career', label: 'Career', cover: 'ridge' },
  { id: 'academics', label: 'Academics', cover: 'strata' },
  { id: 'health', label: 'Health', cover: 'river' },
  { id: 'personal', label: 'Personal', cover: 'dawn' },
  { id: 'financial', label: 'Financial', cover: 'terraces' },
  { id: 'skills', label: 'Skills', cover: 'contours' },
  { id: 'relationships', label: 'Relationships', cover: 'dusk' },
  { id: 'experiences', label: 'Experiences', cover: 'coast' },
];
export const GOAL_AREA = lookup<GoalArea, (typeof GOAL_AREAS)[number]>(GOAL_AREAS);

/** `weight` is how much a goal counts towards the yearly climb. */
export const HORIZONS: readonly (Named<Horizon> & { long: string; weight: number })[] = [
  { id: 'daily', label: 'Daily', long: 'Daily goals', weight: 1 },
  { id: 'weekly', label: 'Weekly', long: 'Weekly goals', weight: 2 },
  { id: 'monthly', label: 'Monthly', long: 'Monthly goals', weight: 4 },
  { id: 'quarterly', label: 'Quarterly', long: 'Quarterly goals', weight: 8 },
  { id: 'yearly', label: 'Yearly', long: 'Yearly goals', weight: 12 },
];
export const HORIZON = lookup<Horizon, (typeof HORIZONS)[number]>(HORIZONS);

export const GOAL_STATUS: Record<Goal['status'], string> = { active: 'In progress', paused: 'Paused', completed: 'Completed', archived: 'Archived' };

export const EVENT_KINDS: readonly Named<CalendarEvent['kind']>[] = [
  { id: 'event', label: 'Event' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'important', label: 'Important date' },
  { id: 'deadline', label: 'Deadline' },
];
export const EVENT_KIND = lookup<CalendarEvent['kind'], (typeof EVENT_KINDS)[number]>(EVENT_KINDS);

export const EXERCISES: readonly (Named<ExerciseLog['type']> & { distance: boolean })[] = [
  { id: 'walking', label: 'Walking', distance: true },
  { id: 'running', label: 'Running', distance: true },
  { id: 'gym', label: 'Gym', distance: false },
  { id: 'cycling', label: 'Cycling', distance: true },
  { id: 'yoga', label: 'Yoga', distance: false },
  { id: 'stretching', label: 'Stretching', distance: false },
  { id: 'other', label: 'Something else', distance: true },
];
export const EXERCISE = lookup<ExerciseLog['type'], (typeof EXERCISES)[number]>(EXERCISES);

export const ENTRY_TYPES: readonly (Named<JournalEntry['type']> & { plural: string })[] = [
  { id: 'daily', label: 'Daily entry', plural: 'Daily entries' },
  { id: 'weekly', label: 'Weekly reflection', plural: 'Weekly reflections' },
  { id: 'monthly', label: 'Monthly reflection', plural: 'Monthly reflections' },
  { id: 'memory', label: 'Special memory', plural: 'Special memories' },
  { id: 'milestone', label: 'Milestone', plural: 'Milestones' },
  { id: 'note', label: 'Note', plural: 'Notes' },
];
export const ENTRY_TYPE = lookup<JournalEntry['type'], (typeof ENTRY_TYPES)[number]>(ENTRY_TYPES);

export const MEMORY_KINDS: readonly (Named<Memory['kind']> & { plural: string })[] = [
  { id: 'memory', label: 'Favourite memory', plural: 'Favourite memories' },
  { id: 'photo', label: 'Photo', plural: 'Photos' },
  { id: 'achievement', label: 'Achievement', plural: 'Achievements' },
  { id: 'moment', label: 'Important moment', plural: 'Important moments' },
  { id: 'milestone', label: 'Personal milestone', plural: 'Personal milestones' },
  { id: 'quote', label: 'Meaningful quotation', plural: 'Meaningful quotations' },
];
export const MEMORY_KIND = lookup<Memory['kind'], (typeof MEMORY_KINDS)[number]>(MEMORY_KINDS);

export const VISION_KINDS: readonly Named<VisionItem['kind']>[] = [
  { id: 'image', label: 'Photo' },
  { id: 'quote', label: 'Quotation' },
  { id: 'goal', label: 'Goal card' },
  { id: 'destination', label: 'Dream destination' },
  { id: 'career', label: 'Career aspiration' },
  { id: 'milestone', label: 'Personal milestone' },
];
export const VISION_KIND = lookup<VisionItem['kind'], (typeof VISION_KINDS)[number]>(VISION_KINDS);
export const VISION_AREAS: readonly Named<VisionItem['area']>[] = [
  { id: 'career', label: 'Career' },
  { id: 'health', label: 'Health' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'travel', label: 'Travel' },
  { id: 'growth', label: 'Personal growth' },
  { id: 'experiences', label: 'Experiences' },
];
export const VISION_AREA = lookup<VisionItem['area'], (typeof VISION_AREAS)[number]>(VISION_AREAS);

export const TRACKS: readonly (Named<Topic['track']> & { long: string; tint: Tint })[] = [
  { id: 'dsa', label: 'DSA', long: 'Data structures and algorithms', tint: 'sage' },
  { id: 'language', label: 'Languages', long: 'Programming languages', tint: 'blue' },
  { id: 'core', label: 'Core CS', long: 'Core computer science', tint: 'amber' },
  { id: 'ai', label: 'AI and ML', long: 'AI and machine learning', tint: 'rose' },
];
export const TRACK = lookup<Topic['track'], (typeof TRACKS)[number]>(TRACKS);
export const TOPIC_STATUS: readonly (Named<Topic['status']> & { rank: number })[] = [
  { id: 'new', label: 'Not started', rank: 0 },
  { id: 'learning', label: 'Learning', rank: 1 },
  { id: 'practising', label: 'Practising', rank: 2 },
  { id: 'revising', label: 'Revising', rank: 3 },
  { id: 'solid', label: 'Completed', rank: 4 },
];
export const TOPIC_STATE = lookup<Topic['status'], (typeof TOPIC_STATUS)[number]>(TOPIC_STATUS);
export const CONFIDENCE = ['Not rated', 'Shaky', 'Getting there', 'Fair', 'Good', 'Solid'] as const;

export const SUBJECTS: readonly (Named<StudySession['subject']> & { tint: Tint })[] = [
  { id: 'dsa', label: 'DSA', tint: 'sage' },
  { id: 'language', label: 'Languages', tint: 'blue' },
  { id: 'core', label: 'Core CS', tint: 'amber' },
  { id: 'ai', label: 'AI and ML', tint: 'rose' },
  { id: 'projects', label: 'Projects', tint: 'clay' },
  { id: 'interview', label: 'Interview practice', tint: 'stone' },
  { id: 'aptitude', label: 'Aptitude', tint: 'stone' },
  { id: 'resume', label: 'Resume', tint: 'stone' },
];
export const SUBJECT = lookup<StudySession['subject'], (typeof SUBJECTS)[number]>(SUBJECTS);

export const PROJECT_STATUS: readonly Named<Project['status']>[] = [
  { id: 'idea', label: 'Idea' },
  { id: 'building', label: 'Building' },
  { id: 'testing', label: 'Testing' },
  { id: 'live', label: 'Live' },
  { id: 'paused', label: 'Paused' },
];
export const MOCK_KINDS: readonly Named<MockInterview['kind']>[] = [
  { id: 'technical', label: 'Technical' },
  { id: 'hr', label: 'HR' },
  { id: 'aptitude', label: 'Aptitude' },
  { id: 'design', label: 'System design' },
  { id: 'group', label: 'Group discussion' },
];
export const RATINGS: readonly Named<keyof MockInterview['ratings']>[] = [
  { id: 'knowledge', label: 'Technical knowledge' },
  { id: 'problemSolving', label: 'Problem solving' },
  { id: 'communication', label: 'Communication' },
  { id: 'confidence', label: 'Confidence' },
];
export const ACHIEVEMENT_KINDS: readonly (Named<Achievement['kind']> & { plural: string; prompt: string })[] = [
  { id: 'achievement', label: 'Achievement', plural: 'Major achievements', prompt: 'What did you do?' },
  { id: 'skill', label: 'Skill learned', plural: 'Skills learned', prompt: 'What can you do now?' },
  { id: 'book', label: 'Book read', plural: 'Books read', prompt: 'Title and author' },
  { id: 'personal', label: 'Personal milestone', plural: 'Personal milestones', prompt: 'What happened?' },
  { id: 'memorable', label: 'Memorable day', plural: 'Memorable days', prompt: 'What made it memorable?' },
  { id: 'lesson', label: 'Lesson learned', plural: 'Lessons learned', prompt: 'What do you know now?' },
];

/** Six environments and the hours they keep. */
export const PHASES: readonly { id: Phase; label: string; from: number; hours: string; greeting: string; hello: string }[] = [
  { id: 'dawn', label: 'Early morning', from: 4, hours: '4:00 to 5:59 AM', hello: 'Good morning', greeting: 'The world is quiet. Build something meaningful.' },
  { id: 'morning', label: 'Morning', from: 6, hours: '6:00 to 11:59 AM', hello: 'Good morning', greeting: 'Good morning. A new day, a new opportunity.' },
  { id: 'afternoon', label: 'Afternoon', from: 12, hours: '12:00 to 4:59 PM', hello: 'Good afternoon', greeting: 'Keep going. Your efforts are adding up.' },
  { id: 'evening', label: 'Evening', from: 17, hours: '5:00 to 6:59 PM', hello: 'Good evening', greeting: 'Look how far you\u2019ve come today.' },
  { id: 'night', label: 'Night', from: 19, hours: '7:00 to 10:59 PM', hello: 'Good evening', greeting: 'Slow down. Reflect. Prepare for tomorrow.' },
  { id: 'midnight', label: 'Late night', from: 23, hours: '11:00 PM to 3:59 AM', hello: 'Still up', greeting: 'Even the smallest progress counts.' },
];
export const PHASE = lookup<Phase, (typeof PHASES)[number]>(PHASES);
export function phaseAt(hour: number): Phase {
  if (hour >= 23 || hour < 4) return 'midnight';
  if (hour < 6) return 'dawn';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return hour < 19 ? 'evening' : 'night';
}
