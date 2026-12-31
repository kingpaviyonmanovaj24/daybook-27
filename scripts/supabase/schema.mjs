/**
 * Writes supabase/schema.sql from the same schemas the app checks its records with, so the two cannot drift apart.
 * Node runs the TypeScript file as it is.
 */
import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { schemas } from '../../src/data/schema.ts';

const snake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const DATE = '^\\d{4}-\\d{2}-\\d{2}$';
const STAMP = '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$';
/** Settings that belong to one device and never leave it. Kept in step with src/sync/rows.ts. */
const ONE_DEVICE = ['journalLock', 'browserNotifications', 'lastBackup'];
/** Words Postgres keeps for itself. */
const RESERVED = new Set(['end', 'order', 'except']);
const name = (field) => (RESERVED.has(snake(field)) ? `"${snake(field)}"` : snake(field));
const NAME = { createdAt: 'timestamptz not null default now()', updatedAt: 'timestamptz not null default now()' };

/** One JSON Schema property as a Postgres column. */
function column(field, spec) {
  if (NAME[field]) return `${name(field)} ${NAME[field]}`;
  let s = spec;
  let empty = false;
  if (Array.isArray(s.type)) {
    empty = s.type.includes('null');
    s = { ...s, type: s.type.find((t) => t !== 'null') };
  }
  if (s.anyOf) {
    empty = s.anyOf.some((x) => x.type === 'null');
    const rest = s.anyOf.filter((x) => x.type !== 'null');
    // a choice between plain values reads like a list of them
    s = rest.length === 1 ? rest[0] : rest.every((x) => 'const' in x) ? { type: rest[0].type, enum: rest.map((x) => x.const) } : { type: 'object' };
  }
  const col = name(field);
  const checks = [];
  let type;
  if (s.enum) {
    type = typeof s.enum[0] === 'number' ? 'integer' : 'text';
    checks.push(`${col} in (${s.enum.map((v) => (typeof v === 'number' ? v : quote(v))).join(', ')})`);
  } else if (s.type === 'boolean') type = 'boolean';
  else if (s.type === 'integer' || s.type === 'number') {
    type = s.type === 'integer' ? 'integer' : 'double precision';
    if (s.minimum > Number.MIN_SAFE_INTEGER) checks.push(`${col} >= ${s.minimum}`);
    if (s.maximum < Number.MAX_SAFE_INTEGER) checks.push(`${col} <= ${s.maximum}`);
  } else if (s.type === 'string') {
    // days are dates. Moments stay text: they are the clock on the wall, with no time zone, just as the app keeps them.
    type = s.pattern === DATE ? 'date' : 'text';
    if (s.pattern === STAMP) checks.push(`${col} ~ ${quote(STAMP)}`);
    else if (s.pattern && s.pattern !== DATE) checks.push(`${col} ~ ${quote(s.pattern)}`);
    else if (s.maxLength && s.maxLength < 1_000_000) checks.push(`char_length(${col}) <= ${s.maxLength}`);
  } else type = 'jsonb';
  return `${col} ${type}${empty ? '' : ' not null'}${checks.length ? ` check (${checks.join(' and ')})` : ''}`;
}

const out = [
  `-- DAYBOOK 2027 for Supabase. Written by scripts/supabase/schema.mjs from src/data/schema.ts: change that file, not this one.
--
-- Every row belongs to one person. Row level security is on for every table, and each rule
-- compares the owner with the signed-in user, so nobody can read or change a diary that is not theirs.
-- Paste this into the SQL editor of a new Supabase project, or run it with: supabase db push

-- What was deleted, so that other devices delete it too. Only names are kept here, never contents.
create table public.removed_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  table_name text not null check (table_name in (${Object.keys(schemas).map(quote).join(', ')})),
  id text not null check (char_length(id) <= 200),
  removed_at timestamptz not null,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, table_name, id)
);
-- When each table last changed for each person. Devices listen to this one small table and fetch only what is new.
create table public.sync_marks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  table_name text not null,
  changed_at timestamptz not null,
  primary key (user_id, table_name)
);

-- A late write from another device never replaces a newer one, and never brings back what was deleted after it.
create or replace function public.keep_newest() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  if exists (select 1 from public.removed_records r where r.user_id = new.user_id and r.table_name = tg_table_name and r.id = new.id and r.removed_at >= new.updated_at) then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

-- Tells the person's other devices that something in this table is new.
create or replace function public.mark_changed() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.sync_marks (user_id, table_name, changed_at) values (auth.uid(), tg_table_name, clock_timestamp())
    on conflict (user_id, table_name) do update set changed_at = excluded.changed_at;
  end if;
  return null;
end $$;

-- Deletes the record itself, unless it was changed after it was removed elsewhere.
create or replace function public.remove_record() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.removed_at < old.removed_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  execute format('delete from public.%I where user_id = $1 and id = $2 and updated_at <= $3', new.table_name) using new.user_id, new.id, new.removed_at;
  return new;
end $$;
create trigger remove_record before insert or update on public.removed_records for each row execute function public.remove_record();
create trigger mark_changed after insert or update on public.removed_records for each statement execute function public.mark_changed();
create index removed_records_synced on public.removed_records (user_id, synced_at);

alter table public.removed_records enable row level security;
alter table public.sync_marks enable row level security;
create policy "Only the owner" on public.removed_records for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Only the owner" on public.sync_marks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.removed_records, public.sync_marks from anon;
grant select, insert, update, delete on public.removed_records, public.sync_marks to authenticated;
alter publication supabase_realtime add table public.sync_marks;`,
];
for (const [table, schema] of Object.entries(schemas)) {
  const { properties } = z.toJSONSchema(schema);
  const fields = Object.entries(properties).filter(([f]) => f !== 'id' && !(table === 'user_settings' && ONE_DEVICE.includes(f)));
  const dated = 'date' in properties ? 'date' : 'dueDate' in properties ? 'dueDate' : null;
  out.push(`create table public.${table} (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
${fields.map(([f, s]) => `  ${column(f, s)},`).join('\n')}
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
alter table public.${table} enable row level security;
create policy "Only the owner" on public.${table} for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before insert or update on public.${table} for each row execute function public.keep_newest();
create trigger mark_changed after insert or update or delete on public.${table} for each statement execute function public.mark_changed();
revoke all on public.${table} from anon;
grant select, insert, update, delete on public.${table} to authenticated;
create index ${table}_synced on public.${table} (user_id, synced_at, id);${dated ? `\ncreate index ${table}_by_day on public.${table} (user_id, ${name(dated)});` : ''}`);
}
out.push(`-- Photos, in a private bucket with one folder for each person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do nothing;
create policy "Only the owner's photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);`);
await writeFile(new URL('../../supabase/schema.sql', import.meta.url), `${out.join('\n\n')}\n`);
console.log(`${Object.keys(schemas).length} tables written`);
