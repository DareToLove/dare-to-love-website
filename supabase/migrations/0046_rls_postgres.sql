-- Row-level security on the Supabase side, re-asserted and kept that way.
--
-- ** This runs on SUPABASE POSTGRES, not on the shared Aiven MySQL. **
-- Paste it into the Supabase dashboard SQL editor. Do NOT run it through
-- `npm run migrate`: that script speaks MySQL and refuses anything outside the
-- dtl_ prefix, and every statement below is Postgres.
--
-- What is already true: 0001_init.sql enabled RLS on every table in `public`
-- and wrote no policies, which is deny-all for the anon and authenticated keys.
-- Two things were left open, and this closes them.
--
--   1. RLS applies to the tables that existed when 0001 ran. A table created
--      afterwards - by hand in the dashboard, or by a later migration that
--      forgot - has RLS off, and is then readable by anyone holding the anon
--      key, which ships to browsers by design. The loop below covers whatever
--      is there now; the event trigger at the end keeps covering what arrives
--      later.
--
--   2. RLS decides which rows a grant reaches; it does not remove the grant.
--      Revoking the table privileges from anon and authenticated means a new
--      table that somehow misses RLS is still not readable by a browser key.
--      Default privileges do the same for tables that do not exist yet.
--
-- Deliberately NOT done: `FORCE ROW LEVEL SECURITY`. Forcing would subject the
-- table owner to RLS as well, and with no policies written that locks the owner
-- out of its own tables - including the dashboard SQL editor, which connects as
-- that role. TODO.md's own instruction for creating an ambassador
-- (`insert into profiles (user_id, role) values (...)`, run in the editor)
-- would start failing, and `select * from profiles` there would return nothing
-- rather than saying why. The owner bypass is reachable only by someone already
-- holding database credentials, which is full access by definition, so forcing
-- buys little and costs a working procedure.
--
-- None of this changes what the app can do. Every server read uses the
-- service-role key (src/lib/db/server.ts), which bypasses RLS, and the anon key
-- is used only to read the session cookie server-side (src/lib/auth.ts) - there
-- is no createBrowserClient anywhere in the repo.
--
-- Safe to run more than once.

-- 1: every existing table in public has RLS on.
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- 2: take the grants away from the two browser-reachable roles.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- And from tables that do not exist yet. `for role postgres` names the role
-- these migrations run as, which is the role that will own what it creates.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- 3: keep it true for tables created later.
--
-- Without this, the loop above is a snapshot: correct the day it runs and
-- quietly wrong the first time somebody adds a table in the dashboard.
--
-- Creating an event trigger needs superuser, which Supabase's `postgres` role
-- is not. It is attempted rather than assumed, and a refusal leaves everything
-- above in place: the migration still did its job, and what is lost is the
-- automatic cover for future tables. If it is refused, re-run this file after
-- adding any table, or ask Supabase support to install it.
create or replace function public.enforce_rls_on_new_tables()
returns event_trigger
language plpgsql
as $fn$
declare obj record;
begin
  for obj in select * from pg_event_trigger_ddl_commands()
  loop
    if obj.command_tag = 'CREATE TABLE' and obj.schema_name = 'public' then
      execute format('alter table %s enable row level security', obj.object_identity);
    end if;
  end loop;
end $fn$;

do $$
begin
  execute 'drop event trigger if exists enforce_rls_on_new_tables';
  execute 'create event trigger enforce_rls_on_new_tables '
          'on ddl_command_end when tag in (''CREATE TABLE'') '
          'execute function public.enforce_rls_on_new_tables()';
  raise notice 'event trigger installed: new tables in public will get RLS automatically';
exception
  when insufficient_privilege then
    raise notice 'event trigger NOT installed (needs superuser). Everything else applied. Re-run this file after adding a table.';
end $$;

-- Verification. Both should return no rows.
--
--   -- tables in public without RLS:
--   select tablename from pg_tables
--    where schemaname = 'public' and rowsecurity is false;
--
--   -- grants still held by a browser-reachable role:
--   select table_name, grantee, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public'
--      and grantee in ('anon', 'authenticated');
