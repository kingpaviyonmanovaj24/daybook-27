/** Record types by their everyday names. Import from here, not from the schemas, to keep zod out of the main bundle. */
import type { Row } from './schema';

export type { Row, TableName } from './schema';
export type { Recurrence } from '../lib/recurrence';

export type Settings = Row<'user_settings'>;
export type Task = Row<'tasks'>;
export type TaskOccurrence = Row<'task_occurrences'>;
export type Reminder = Row<'reminders'>;
export type ReminderLog = Row<'reminder_log'>;
export type CalendarEvent = Row<'calendar_events'>;
export type Goal = Row<'goals'>;
export type Milestone = Row<'goal_milestones'>;
export type Habit = Row<'habits'>;
export type HabitLog = Row<'habit_logs'>;
export type WaterLog = Row<'water_logs'>;
export type SleepLog = Row<'sleep_logs'>;
export type ExerciseLog = Row<'exercise_logs'>;
export type MoodLog = Row<'mood_logs'>;
export type DayNote = Row<'day_notes'>;
export type JournalEntry = Row<'journal_entries'>;
export type Media = Row<'journal_media'>;
export type Memory = Row<'memories'>;
export type VisionItem = Row<'vision_board_items'>;
export type FocusSession = Row<'focus_sessions'>;
export type StopwatchSession = Row<'stopwatch_sessions'>;
export type Topic = Row<'placement_topics'>;
export type Problem = Row<'placement_problems'>;
export type StudySession = Row<'placement_study_sessions'>;
export type Project = Row<'projects'>;
export type Question = Row<'interview_questions'>;
export type MockInterview = Row<'mock_interviews'>;
export type ReviewEntry = Row<'review_entries'>;
export type MonthlyPlan = Row<'monthly_plans'>;
export type DailyReport = Row<'daily_reports'>;
export type MonthlyReview = Row<'monthly_reviews'>;
export type Achievement = Row<'achievements'>;

export type Category = Task['category'];
export type Priority = Task['priority'];
export type Mood = MoodLog['mood'];
export type GoalArea = Goal['area'];
export type Horizon = Goal['horizon'];
export type Step = { id: string; text: string; done: boolean };
export type Tint = Habit['color'];
export type Phase = Exclude<Settings['theme'], 'auto'>;
