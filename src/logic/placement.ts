import { data, rows } from '../data/store';
import { SUBJECT } from '../data/constants';
import { weekOf, type DateKey } from '../lib/dates';
import type { Diary } from './diary';
import type { MockInterview, Problem, Project, StudySession, Topic } from '../data/types';

/** Concepts ticked, or the stage reached when a topic has no checklist. Marking it completed settles it. */
export function topicValue(t: Topic): number {
  if (t.status === 'solid') return 1;
  if (t.checklist.length) return Math.min(0.99, t.checklist.filter((c) => c.done).length / t.checklist.length);
  return { new: 0, learning: 0.25, practising: 0.5, revising: 0.75 }[t.status];
}
/** What a study session is called: its own name, else its topic, else its subject. */
export const studyName = (s: StudySession) => s.title || (s.topicId && (data().placement_topics[s.topicId] as Topic | undefined)?.name) || SUBJECT[s.subject].label;
export const projectValue = (p: Project) => (p.steps.length ? p.steps.filter((s) => s.done).length / p.steps.length : 0);
export const projectDone = (p: Project) => p.steps.length > 0 && p.steps.every((s) => s.done);
export const mockAverage = (m: MockInterview) => Object.values(m.ratings).reduce((a, b) => a + b, 0) / 4;
const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

export const topicsIn = (diary: Diary, track: Topic['track']) => rows<'placement_topics'>(diary.t.placement_topics).filter((t) => t.track === track).sort((a, b) => a.order - b.order || (a.createdAt < b.createdAt ? -1 : 1));
const problemGroups = new WeakMap<object, Map<string, Problem[]>>();
export function problemsByTopic(diary: Diary): Map<string, Problem[]> {
  const table = diary.t.placement_problems;
  let map = problemGroups.get(table);
  if (!map) {
    map = new Map();
    for (const p of Object.values(table)) map.set(p.topicId, [...(map.get(p.topicId) ?? []), p]);
    problemGroups.set(table, map);
  }
  return map;
}

export interface Weighted {
  id: string;
  label: string;
  weight: number;
  value: number;
  detail: string;
}
export interface Preparation {
  overall: number;
  areas: Weighted[];
  readiness: number;
  readinessParts: Weighted[];
  topics: number;
  topicsDone: number;
  solved: number;
  attempted: number;
  projects: number;
  projectsDone: number;
  mocks: MockInterview[];
  studyMinutes: number;
  days: number;
}

const weigh = (parts: Weighted[]) => parts.reduce((n, p) => n + p.weight * p.value, 0) / parts.reduce((n, p) => n + p.weight, 0);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function preparation(diary: Diary): Preparation {
  const track = (id: Topic['track']) => {
    const list = topicsIn(diary, id);
    return { value: mean(list.map(topicValue)), done: list.filter((t) => t.status === 'solid').length, total: list.length };
  };
  const dsa = track('dsa');
  const core = track('core');
  const language = track('language');
  const ai = track('ai');
  const projects = rows<'projects'>(diary.t.projects);
  const projectsDone = projects.filter(projectDone).length;
  const areas: Weighted[] = [
    { id: 'dsa', label: 'DSA', weight: 40, value: dsa.value, detail: `${dsa.done} of ${dsa.total} topics completed` },
    { id: 'core', label: 'Core CS', weight: 20, value: core.value, detail: `${core.done} of ${core.total} subjects completed` },
    { id: 'language', label: 'Languages', weight: 15, value: language.value, detail: `${language.done} of ${language.total} completed` },
    { id: 'ai', label: 'AI and ML', weight: 15, value: ai.value, detail: `${ai.done} of ${ai.total} topics completed` },
    { id: 'projects', label: 'Projects', weight: 10, value: mean(projects.map(projectValue)), detail: projects.length ? `${projectsDone} of ${projects.length} finished` : 'None added yet' },
  ];
  const overall = weigh(areas);

  const mocks = rows<'mock_interviews'>(diary.t.mock_interviews).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const recent = mocks.slice(0, 3).map(mockAverage);
  const questions = rows<'interview_questions'>(diary.t.interview_questions);
  const ready = questions.filter((q) => q.status === 'ready').length;
  const { resume } = diary.settings;
  const ticks = resume.checklist.filter((c) => c.done).length;
  const readinessParts: Weighted[] = [
    { id: 'overall', label: 'Preparation', weight: 50, value: overall, detail: 'the overall progress above' },
    { id: 'mocks', label: 'Mock interviews', weight: 20, value: recent.length ? (mean(recent) - 1) / 4 : 0, detail: recent.length ? `last ${count(recent.length, 'mock')} averaged ${mean(recent).toFixed(1)} of 5` : 'none recorded yet' },
    { id: 'questions', label: 'Prepared answers', weight: 15, value: questions.length ? ready / questions.length : 0, detail: questions.length ? `${ready} of ${questions.length} ready` : 'none added yet' },
    { id: 'resume', label: 'Resume', weight: 15, value: resume.status === 'ready' ? 1 : resume.checklist.length ? Math.min(0.99, ticks / resume.checklist.length) : 0, detail: resume.status === 'ready' ? 'marked ready' : `${ticks} of ${resume.checklist.length} checks done` },
  ];

  const problems = rows<'placement_problems'>(diary.t.placement_problems);
  const study = rows<'placement_study_sessions'>(diary.t.placement_study_sessions).filter((s) => s.actual > 0);
  const focus = rows<'focus_sessions'>(diary.t.focus_sessions).filter((f) => f.mode === 'focus' && f.linkType === 'placement');
  const topics = rows<'placement_topics'>(diary.t.placement_topics);
  return {
    overall, areas, readiness: weigh(readinessParts), readinessParts,
    topics: topics.length,
    topicsDone: topics.filter((t) => t.status === 'solid').length,
    solved: problems.filter((p) => p.status === 'solved').length,
    attempted: problems.length,
    projects: projects.length,
    projectsDone, mocks,
    studyMinutes: study.reduce((n, s) => n + s.actual, 0) + focus.reduce((n, f) => n + f.minutes, 0),
    days: new Set([...study, ...focus, ...problems].map((r) => r.date)).size,
  };
}

export interface StudyWeek {
  start: DateKey;
  minutes: number;
  solved: number;
  days: number;
}
export function studyWeek(diary: Diary, day: DateKey): StudyWeek {
  const days = weekOf(day, diary.settings.weekStart).map((d) => diary.day(d));
  return {
    start: days[0]!.date,
    minutes: days.reduce((n, d) => n + d.studyMinutes, 0),
    solved: days.reduce((n, d) => n + d.problems.filter((p) => p.status === 'solved').length, 0),
    days: days.filter((d) => d.studyMinutes > 0 || d.problems.length).length,
  };
}
