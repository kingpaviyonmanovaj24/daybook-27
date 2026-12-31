-- DAYBOOK 2027 for Supabase. Written by scripts/supabase/schema.mjs from src/data/schema.ts: change that file, not this one.
--
-- Every row belongs to one person. Row level security is on for every table, and each rule
-- compares the owner with the signed-in user, so nobody can read or change a diary that is not theirs.
-- Paste this into the SQL editor of a new Supabase project, or run it with: supabase db push

-- A late write from another device never replaces a newer one.
create or replace function public.keep_newest() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end $$;

create table public.user_settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 400),
  about text not null check (char_length(about) <= 400),
  avatar_id text check (char_length(avatar_id) <= 120),
  onboarded boolean not null,
  time_zone text not null check (char_length(time_zone) <= 400),
  theme text not null check (theme in ('auto', 'dawn', 'morning', 'afternoon', 'evening', 'night', 'midnight')),
  accent text not null check (accent in ('auto', 'sage', 'blue', 'amber', 'clay', 'rose')),
  fonts text not null check (fonts in ('lora', 'playfair')),
  week_start integer not null check (week_start in (0, 1)),
  time_format text not null check (time_format in ('12h', '24h')),
  sounds boolean not null,
  calm boolean not null,
  browser_notifications boolean not null,
  water_target integer check (water_target >= 100 and water_target <= 10000),
  water_sizes jsonb not null,
  sleep_target integer not null check (sleep_target >= 60 and sleep_target <= 960),
  bedtime text not null check (bedtime ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  wake_time text not null check (wake_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  focus_target integer not null check (focus_target >= 5 and focus_target <= 1440),
  study_target integer not null check (study_target >= 5 and study_target <= 1440),
  weekly_study_target integer not null check (weekly_study_target >= 0 and weekly_study_target <= 10000),
  weekly_problem_target integer not null check (weekly_problem_target >= 0 and weekly_problem_target <= 1000),
  habits_count_skips boolean not null,
  journal_start text not null check (journal_start in ('free', 'guided')),
  journal_lines boolean not null,
  hide_previews boolean not null,
  wellness jsonb not null,
  nudges jsonb not null,
  score jsonb not null,
  pomodoro jsonb not null,
  resume jsonb not null,
  last_backup text,
  primary key (user_id, id)
);
alter table public.user_settings enable row level security;
create policy "Only the owner" on public.user_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.user_settings for each row execute function public.keep_newest();
revoke all on public.user_settings from anon;
grant select, insert, update, delete on public.user_settings to authenticated;
create index user_settings_changed on public.user_settings (user_id, updated_at);

create table public.tasks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) <= 400),
  description text not null check (char_length(description) <= 20000),
  notes text not null check (char_length(notes) <= 20000),
  category text not null check (category in ('personal', 'college', 'placement', 'health', 'learning', 'projects', 'exercise', 'other')),
  priority text not null check (priority in ('low', 'medium', 'high', 'urgent')),
  date date not null,
  start text check (start ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  "end" text check ("end" ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  done boolean not null,
  completed_at text,
  repeat jsonb,
  remind integer check (remind >= 0 and remind <= 20160),
  goal_id text check (char_length(goal_id) <= 120),
  milestone_id text check (char_length(milestone_id) <= 120),
  project_id text check (char_length(project_id) <= 120),
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.tasks enable row level security;
create policy "Only the owner" on public.tasks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.tasks for each row execute function public.keep_newest();
revoke all on public.tasks from anon;
grant select, insert, update, delete on public.tasks to authenticated;
create index tasks_changed on public.tasks (user_id, updated_at);
create index tasks_by_day on public.tasks (user_id, date);

create table public.task_occurrences (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  task_id text not null check (char_length(task_id) <= 120),
  date date not null,
  done boolean not null,
  completed_at text,
  skipped boolean not null,
  primary key (user_id, id)
);
alter table public.task_occurrences enable row level security;
create policy "Only the owner" on public.task_occurrences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.task_occurrences for each row execute function public.keep_newest();
revoke all on public.task_occurrences from anon;
grant select, insert, update, delete on public.task_occurrences to authenticated;
create index task_occurrences_changed on public.task_occurrences (user_id, updated_at);
create index task_occurrences_by_day on public.task_occurrences (user_id, date);

create table public.reminders (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) <= 400),
  notes text not null check (char_length(notes) <= 20000),
  date date not null,
  time text not null check (time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  repeat jsonb,
  every_minutes integer check (every_minutes >= 5 and every_minutes <= 720),
  until_time text check (until_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  priority text not null check (priority in ('low', 'medium', 'high', 'urgent')),
  active boolean not null,
  primary key (user_id, id)
);
alter table public.reminders enable row level security;
create policy "Only the owner" on public.reminders for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.reminders for each row execute function public.keep_newest();
revoke all on public.reminders from anon;
grant select, insert, update, delete on public.reminders to authenticated;
create index reminders_changed on public.reminders (user_id, updated_at);
create index reminders_by_day on public.reminders (user_id, date);

create table public.reminder_log (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source text not null check (source in ('reminder', 'task', 'event', 'habit', 'water', 'bedtime', 'wake', 'journal', 'wrapUp', 'focus')),
  source_id text not null check (char_length(source_id) <= 120),
  title text not null check (char_length(title) <= 400),
  body text not null check (char_length(body) <= 400),
  due text not null check (due ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  status text not null check (status in ('due', 'snoozed', 'done', 'dismissed', 'missed')),
  snoozed_until text check (snoozed_until ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  priority text not null check (priority in ('low', 'medium', 'high', 'urgent')),
  link text check (char_length(link) <= 400),
  primary key (user_id, id)
);
alter table public.reminder_log enable row level security;
create policy "Only the owner" on public.reminder_log for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.reminder_log for each row execute function public.keep_newest();
revoke all on public.reminder_log from anon;
grant select, insert, update, delete on public.reminder_log to authenticated;
create index reminder_log_changed on public.reminder_log (user_id, updated_at);

create table public.calendar_events (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) <= 400),
  kind text not null check (kind in ('event', 'birthday', 'important', 'deadline')),
  category text not null check (category in ('personal', 'college', 'placement', 'health', 'learning', 'projects', 'exercise', 'other')),
  date date not null,
  end_date date,
  start text check (start ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  "end" text check ("end" ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  location text not null check (char_length(location) <= 400),
  notes text not null check (char_length(notes) <= 20000),
  repeat jsonb,
  "except" jsonb not null,
  remind integer check (remind >= 0 and remind <= 20160),
  done boolean not null,
  primary key (user_id, id)
);
alter table public.calendar_events enable row level security;
create policy "Only the owner" on public.calendar_events for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.calendar_events for each row execute function public.keep_newest();
revoke all on public.calendar_events from anon;
grant select, insert, update, delete on public.calendar_events to authenticated;
create index calendar_events_changed on public.calendar_events (user_id, updated_at);
create index calendar_events_by_day on public.calendar_events (user_id, date);

create table public.goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) <= 400),
  description text not null check (char_length(description) <= 20000),
  area text not null check (area in ('career', 'academics', 'health', 'personal', 'financial', 'skills', 'relationships', 'experiences')),
  horizon text not null check (horizon in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  start_date date not null,
  target_date date not null,
  priority text not null check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null check (status in ('active', 'paused', 'completed', 'archived')),
  completed_on date,
  notes text not null check (char_length(notes) <= 20000),
  habit_ids jsonb not null,
  cover text not null check (char_length(cover) <= 400),
  cover_id text check (char_length(cover_id) <= 120),
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.goals enable row level security;
create policy "Only the owner" on public.goals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.goals for each row execute function public.keep_newest();
revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated;
create index goals_changed on public.goals (user_id, updated_at);

create table public.goal_milestones (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  goal_id text not null check (char_length(goal_id) <= 120),
  title text not null check (char_length(title) <= 400),
  due_date date,
  done boolean not null,
  completed_on date,
  steps jsonb not null,
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.goal_milestones enable row level security;
create policy "Only the owner" on public.goal_milestones for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.goal_milestones for each row execute function public.keep_newest();
revoke all on public.goal_milestones from anon;
grant select, insert, update, delete on public.goal_milestones to authenticated;
create index goal_milestones_changed on public.goal_milestones (user_id, updated_at);
create index goal_milestones_by_day on public.goal_milestones (user_id, due_date);

create table public.habits (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 400),
  icon text not null check (char_length(icon) <= 400),
  color text not null check (color in ('sage', 'blue', 'amber', 'clay', 'rose', 'stone')),
  frequency jsonb not null,
  start_date date not null,
  target_days integer check (target_days >= 1 and target_days <= 366),
  remind_at text check (remind_at ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  pauses jsonb not null,
  archived_on date,
  notes text not null check (char_length(notes) <= 20000),
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.habits enable row level security;
create policy "Only the owner" on public.habits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.habits for each row execute function public.keep_newest();
revoke all on public.habits from anon;
grant select, insert, update, delete on public.habits to authenticated;
create index habits_changed on public.habits (user_id, updated_at);

create table public.habit_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  habit_id text not null check (char_length(habit_id) <= 120),
  date date not null,
  status text not null check (status in ('done', 'skipped')),
  primary key (user_id, id)
);
alter table public.habit_logs enable row level security;
create policy "Only the owner" on public.habit_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.habit_logs for each row execute function public.keep_newest();
revoke all on public.habit_logs from anon;
grant select, insert, update, delete on public.habit_logs to authenticated;
create index habit_logs_changed on public.habit_logs (user_id, updated_at);
create index habit_logs_by_day on public.habit_logs (user_id, date);

create table public.water_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  time text not null check (time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  ml integer not null check (ml >= 1 and ml <= 10000),
  primary key (user_id, id)
);
alter table public.water_logs enable row level security;
create policy "Only the owner" on public.water_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.water_logs for each row execute function public.keep_newest();
revoke all on public.water_logs from anon;
grant select, insert, update, delete on public.water_logs to authenticated;
create index water_logs_changed on public.water_logs (user_id, updated_at);
create index water_logs_by_day on public.water_logs (user_id, date);

create table public.sleep_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  bedtime text not null check (bedtime ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  wake text not null check (wake ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  minutes integer not null check (minutes >= 1 and minutes <= 1440),
  quality integer not null check (quality >= 0 and quality <= 5),
  notes text not null check (char_length(notes) <= 20000),
  primary key (user_id, id)
);
alter table public.sleep_logs enable row level security;
create policy "Only the owner" on public.sleep_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.sleep_logs for each row execute function public.keep_newest();
revoke all on public.sleep_logs from anon;
grant select, insert, update, delete on public.sleep_logs to authenticated;
create index sleep_logs_changed on public.sleep_logs (user_id, updated_at);
create index sleep_logs_by_day on public.sleep_logs (user_id, date);

create table public.exercise_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  type text not null check (type in ('walking', 'running', 'gym', 'cycling', 'yoga', 'stretching', 'other')),
  minutes integer not null check (minutes >= 1 and minutes <= 1440),
  km double precision check (km >= 0 and km <= 1000),
  notes text not null check (char_length(notes) <= 20000),
  primary key (user_id, id)
);
alter table public.exercise_logs enable row level security;
create policy "Only the owner" on public.exercise_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.exercise_logs for each row execute function public.keep_newest();
revoke all on public.exercise_logs from anon;
grant select, insert, update, delete on public.exercise_logs to authenticated;
create index exercise_logs_changed on public.exercise_logs (user_id, updated_at);
create index exercise_logs_by_day on public.exercise_logs (user_id, date);

create table public.mood_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  mood text not null check (mood in ('amazing', 'happy', 'calm', 'neutral', 'tired', 'stressed', 'sad')),
  note text not null check (char_length(note) <= 20000),
  primary key (user_id, id)
);
alter table public.mood_logs enable row level security;
create policy "Only the owner" on public.mood_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.mood_logs for each row execute function public.keep_newest();
revoke all on public.mood_logs from anon;
grant select, insert, update, delete on public.mood_logs to authenticated;
create index mood_logs_changed on public.mood_logs (user_id, updated_at);
create index mood_logs_by_day on public.mood_logs (user_id, date);

create table public.day_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  important text not null check (char_length(important) <= 400),
  main_goal text not null check (char_length(main_goal) <= 400),
  improve text not null check (char_length(improve) <= 400),
  look_forward text not null check (char_length(look_forward) <= 400),
  wellness jsonb not null,
  health_note text not null check (char_length(health_note) <= 20000),
  rest boolean not null,
  milestone text not null check (char_length(milestone) <= 400),
  primary key (user_id, id)
);
alter table public.day_notes enable row level security;
create policy "Only the owner" on public.day_notes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.day_notes for each row execute function public.keep_newest();
revoke all on public.day_notes from anon;
grant select, insert, update, delete on public.day_notes to authenticated;
create index day_notes_changed on public.day_notes (user_id, updated_at);
create index day_notes_by_day on public.day_notes (user_id, date);

create table public.journal_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  type text not null check (type in ('daily', 'weekly', 'monthly', 'memory', 'milestone', 'note')),
  title text not null check (char_length(title) <= 400),
  html text not null,
  text text not null,
  words integer not null check (words >= 0),
  tags jsonb not null,
  mood text check (mood in ('amazing', 'happy', 'calm', 'neutral', 'tired', 'stressed', 'sad')),
  location text not null check (char_length(location) <= 400),
  cover_id text check (char_length(cover_id) <= 120),
  favorite boolean not null,
  draft boolean not null,
  primary key (user_id, id)
);
alter table public.journal_entries enable row level security;
create policy "Only the owner" on public.journal_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.journal_entries for each row execute function public.keep_newest();
revoke all on public.journal_entries from anon;
grant select, insert, update, delete on public.journal_entries to authenticated;
create index journal_entries_changed on public.journal_entries (user_id, updated_at);
create index journal_entries_by_day on public.journal_entries (user_id, date);

create table public.journal_media (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 400),
  type text not null check (char_length(type) <= 400),
  size double precision not null,
  width double precision not null,
  height double precision not null,
  primary key (user_id, id)
);
alter table public.journal_media enable row level security;
create policy "Only the owner" on public.journal_media for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.journal_media for each row execute function public.keep_newest();
revoke all on public.journal_media from anon;
grant select, insert, update, delete on public.journal_media to authenticated;
create index journal_media_changed on public.journal_media (user_id, updated_at);

create table public.memories (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('memory', 'photo', 'achievement', 'moment', 'milestone', 'quote')),
  title text not null check (char_length(title) <= 400),
  text text not null check (char_length(text) <= 20000),
  date date not null,
  media_id text check (char_length(media_id) <= 120),
  entry_id text check (char_length(entry_id) <= 120),
  primary key (user_id, id)
);
alter table public.memories enable row level security;
create policy "Only the owner" on public.memories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.memories for each row execute function public.keep_newest();
revoke all on public.memories from anon;
grant select, insert, update, delete on public.memories to authenticated;
create index memories_changed on public.memories (user_id, updated_at);
create index memories_by_day on public.memories (user_id, date);

create table public.vision_board_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('image', 'quote', 'goal', 'destination', 'career', 'milestone')),
  area text not null check (area in ('career', 'health', 'lifestyle', 'travel', 'growth', 'experiences')),
  title text not null check (char_length(title) <= 400),
  text text not null check (char_length(text) <= 20000),
  media_id text check (char_length(media_id) <= 120),
  goal_id text check (char_length(goal_id) <= 120),
  paper text not null check (paper in ('ivory', 'sage', 'blue', 'amber', 'ink')),
  x double precision not null,
  y double precision not null,
  w double precision not null check (w >= 60 and w <= 1600),
  h double precision not null check (h >= 40 and h <= 1600),
  tilt double precision not null check (tilt >= -30 and tilt <= 30),
  z double precision not null,
  primary key (user_id, id)
);
alter table public.vision_board_items enable row level security;
create policy "Only the owner" on public.vision_board_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.vision_board_items for each row execute function public.keep_newest();
revoke all on public.vision_board_items from anon;
grant select, insert, update, delete on public.vision_board_items to authenticated;
create index vision_board_items_changed on public.vision_board_items (user_id, updated_at);

create table public.focus_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  started_at text not null check (started_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  ended_at text not null check (ended_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  mode text not null check (mode in ('focus', 'short', 'long')),
  planned double precision not null check (planned >= 0),
  minutes double precision not null check (minutes >= 0 and minutes <= 1440),
  complete boolean not null,
  link_type text not null check (link_type in ('none', 'task', 'goal', 'placement', 'study', 'project')),
  link_id text check (char_length(link_id) <= 120),
  label text not null check (char_length(label) <= 400),
  primary key (user_id, id)
);
alter table public.focus_sessions enable row level security;
create policy "Only the owner" on public.focus_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.focus_sessions for each row execute function public.keep_newest();
revoke all on public.focus_sessions from anon;
grant select, insert, update, delete on public.focus_sessions to authenticated;
create index focus_sessions_changed on public.focus_sessions (user_id, updated_at);
create index focus_sessions_by_day on public.focus_sessions (user_id, date);

create table public.stopwatch_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  started_at text not null check (started_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  ms double precision not null check (ms >= 0),
  laps jsonb not null,
  label text not null check (char_length(label) <= 400),
  counts_as_focus boolean not null,
  primary key (user_id, id)
);
alter table public.stopwatch_sessions enable row level security;
create policy "Only the owner" on public.stopwatch_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.stopwatch_sessions for each row execute function public.keep_newest();
revoke all on public.stopwatch_sessions from anon;
grant select, insert, update, delete on public.stopwatch_sessions to authenticated;
create index stopwatch_sessions_changed on public.stopwatch_sessions (user_id, updated_at);
create index stopwatch_sessions_by_day on public.stopwatch_sessions (user_id, date);

create table public.placement_topics (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  track text not null check (track in ('dsa', 'language', 'core', 'ai')),
  name text not null check (char_length(name) <= 400),
  status text not null check (status in ('new', 'learning', 'practising', 'revising', 'solid')),
  confidence integer not null check (confidence >= 0 and confidence <= 5),
  checklist jsonb not null,
  revise_on date,
  revised_on date,
  notes text not null check (char_length(notes) <= 20000),
  resources jsonb not null,
  project_ids jsonb not null,
  custom boolean not null,
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.placement_topics enable row level security;
create policy "Only the owner" on public.placement_topics for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.placement_topics for each row execute function public.keep_newest();
revoke all on public.placement_topics from anon;
grant select, insert, update, delete on public.placement_topics to authenticated;
create index placement_topics_changed on public.placement_topics (user_id, updated_at);

create table public.placement_problems (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  topic_id text not null check (char_length(topic_id) <= 120),
  title text not null check (char_length(title) <= 400),
  source text not null check (char_length(source) <= 400),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  status text not null check (status in ('attempted', 'solved')),
  revision text not null check (revision in ('none', 'due', 'revised')),
  date date not null,
  url text not null check (char_length(url) <= 400),
  notes text not null check (char_length(notes) <= 20000),
  primary key (user_id, id)
);
alter table public.placement_problems enable row level security;
create policy "Only the owner" on public.placement_problems for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.placement_problems for each row execute function public.keep_newest();
revoke all on public.placement_problems from anon;
grant select, insert, update, delete on public.placement_problems to authenticated;
create index placement_problems_changed on public.placement_problems (user_id, updated_at);
create index placement_problems_by_day on public.placement_problems (user_id, date);

create table public.placement_study_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  start text check (start ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  title text not null check (char_length(title) <= 400),
  subject text not null check (subject in ('dsa', 'language', 'core', 'ai', 'projects', 'interview', 'aptitude', 'resume')),
  topic_id text check (char_length(topic_id) <= 120),
  planned integer not null check (planned >= 5 and planned <= 1440),
  actual integer not null check (actual >= 0 and actual <= 1440),
  done boolean not null,
  notes text not null check (char_length(notes) <= 20000),
  primary key (user_id, id)
);
alter table public.placement_study_sessions enable row level security;
create policy "Only the owner" on public.placement_study_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.placement_study_sessions for each row execute function public.keep_newest();
revoke all on public.placement_study_sessions from anon;
grant select, insert, update, delete on public.placement_study_sessions to authenticated;
create index placement_study_sessions_changed on public.placement_study_sessions (user_id, updated_at);
create index placement_study_sessions_by_day on public.placement_study_sessions (user_id, date);

create table public.projects (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(name) <= 400),
  problem text not null check (char_length(problem) <= 20000),
  tech jsonb not null,
  status text not null check (status in ('idea', 'building', 'testing', 'live', 'paused')),
  github text not null check (char_length(github) <= 400),
  live text not null check (char_length(live) <= 400),
  docs text not null check (char_length(docs) <= 20000),
  steps jsonb not null,
  completed_on date,
  "order" double precision not null,
  primary key (user_id, id)
);
alter table public.projects enable row level security;
create policy "Only the owner" on public.projects for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.projects for each row execute function public.keep_newest();
revoke all on public.projects from anon;
grant select, insert, update, delete on public.projects to authenticated;
create index projects_changed on public.projects (user_id, updated_at);

create table public.interview_questions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('technical', 'hr')),
  topic text not null check (char_length(topic) <= 400),
  question text not null check (char_length(question) <= 20000),
  answer text not null check (char_length(answer) <= 20000),
  status text not null check (status in ('to-prepare', 'drafted', 'ready')),
  primary key (user_id, id)
);
alter table public.interview_questions enable row level security;
create policy "Only the owner" on public.interview_questions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.interview_questions for each row execute function public.keep_newest();
revoke all on public.interview_questions from anon;
grant select, insert, update, delete on public.interview_questions to authenticated;
create index interview_questions_changed on public.interview_questions (user_id, updated_at);

create table public.mock_interviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  kind text not null check (kind in ('technical', 'hr', 'aptitude', 'design', 'group')),
  with_whom text not null check (char_length(with_whom) <= 400),
  ratings jsonb not null,
  feedback text not null check (char_length(feedback) <= 20000),
  weak_areas jsonb not null,
  plan text not null check (char_length(plan) <= 20000),
  primary key (user_id, id)
);
alter table public.mock_interviews enable row level security;
create policy "Only the owner" on public.mock_interviews for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.mock_interviews for each row execute function public.keep_newest();
revoke all on public.mock_interviews from anon;
grant select, insert, update, delete on public.mock_interviews to authenticated;
create index mock_interviews_changed on public.mock_interviews (user_id, updated_at);
create index mock_interviews_by_day on public.mock_interviews (user_id, date);

create table public.review_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  period text not null check (period in ('daily', 'weekly', 'monthly', 'yearly')),
  key text not null check (char_length(key) <= 400),
  answers jsonb not null,
  rating integer not null check (rating >= 0 and rating <= 5),
  primary key (user_id, id)
);
alter table public.review_entries enable row level security;
create policy "Only the owner" on public.review_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.review_entries for each row execute function public.keep_newest();
revoke all on public.review_entries from anon;
grant select, insert, update, delete on public.review_entries to authenticated;
create index review_entries_changed on public.review_entries (user_id, updated_at);

create table public.monthly_plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  theme text not null check (char_length(theme) <= 400),
  intention text not null check (char_length(intention) <= 20000),
  priorities jsonb not null,
  achievements text not null check (char_length(achievements) <= 20000),
  challenges text not null check (char_length(challenges) <= 20000),
  lessons text not null check (char_length(lessons) <= 20000),
  keep_habits jsonb not null,
  drop_habits jsonb not null,
  dates text not null check (char_length(dates) <= 20000),
  habit_target text not null check (char_length(habit_target) <= 400),
  learning_target text not null check (char_length(learning_target) <= 400),
  health_target text not null check (char_length(health_target) <= 400),
  placement_target text not null check (char_length(placement_target) <= 400),
  personal text not null check (char_length(personal) <= 20000),
  opened boolean not null,
  primary key (user_id, id)
);
alter table public.monthly_plans enable row level security;
create policy "Only the owner" on public.monthly_plans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.monthly_plans for each row execute function public.keep_newest();
revoke all on public.monthly_plans from anon;
grant select, insert, update, delete on public.monthly_plans to authenticated;
create index monthly_plans_changed on public.monthly_plans (user_id, updated_at);

create table public.achievements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('achievement', 'skill', 'book', 'personal', 'lesson', 'memorable')),
  title text not null check (char_length(title) <= 400),
  note text not null check (char_length(note) <= 20000),
  date date not null,
  primary key (user_id, id)
);
alter table public.achievements enable row level security;
create policy "Only the owner" on public.achievements for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.achievements for each row execute function public.keep_newest();
revoke all on public.achievements from anon;
grant select, insert, update, delete on public.achievements to authenticated;
create index achievements_changed on public.achievements (user_id, updated_at);
create index achievements_by_day on public.achievements (user_id, date);

-- Photos, in a private bucket with one folder for each person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do nothing;
create policy "Only the owner's photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
