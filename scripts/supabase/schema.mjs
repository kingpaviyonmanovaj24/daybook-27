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

-- A late write from another device never replaces a newer one.
create or replace function public.keep_newest() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end $$;`,
];
for (const [table, schema] of Object.entries(schemas)) {
  const { properties } = z.toJSONSchema(schema);
  const fields = Object.entries(properties).filter(([f]) => f !== 'id' && !(table === 'user_settings' && f === 'journalLock'));
  const dated = 'date' in properties ? 'date' : 'dueDate' in properties ? 'dueDate' : null;
  out.push(`create table public.${table} (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
${fields.map(([f, s]) => `  ${column(f, s)},`).join('\n')}
  primary key (user_id, id)
);
alter table public.${table} enable row level security;
create policy "Only the owner" on public.${table} for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create trigger keep_newest before update on public.${table} for each row execute function public.keep_newest();
revoke all on public.${table} from anon;
grant select, insert, update, delete on public.${table} to authenticated;
create index ${table}_changed on public.${table} (user_id, updated_at);${dated ? `\ncreate index ${table}_by_day on public.${table} (user_id, ${name(dated)});` : ''}`);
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
