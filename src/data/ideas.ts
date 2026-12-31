/** Suggestions offered as starting points. Nothing here is saved until someone chooses it. */
import type { Habit } from './types';

export interface HabitIdea {
  name: string;
  icon: string;
  color: Habit['color'];
  frequency?: Habit['frequency'];
}
export const HABIT_IDEAS: HabitIdea[] = [
  { name: 'Wake up early', icon: 'Sunrise', color: 'amber' },
  { name: 'Solve coding problems', icon: 'Code2', color: 'blue' },
  { name: 'Read', icon: 'BookOpen', color: 'clay' },
  { name: 'Exercise', icon: 'Dumbbell', color: 'sage', frequency: { kind: 'weekly', times: 4 } },
  { name: 'Drink enough water', icon: 'Droplet', color: 'blue' },
  { name: 'Sleep on time', icon: 'Bed', color: 'stone' },
  { name: 'Learn something new', icon: 'Lightbulb', color: 'amber' },
  { name: 'Journal', icon: 'NotebookPen', color: 'rose' },
  { name: 'Revise DSA', icon: 'GraduationCap', color: 'sage', frequency: { kind: 'weekdays', days: [1, 3, 5] } },
];

export const PLACEMENT_GOAL = {
  title: 'Become placement-ready',
  milestones: ['Master DSA fundamentals', 'Complete core CS revision', 'Build portfolio projects', 'Complete aptitude preparation', 'Practise mock interviews', 'Prepare resume'],
};
