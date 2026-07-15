create table programs (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text not null default '',
  active boolean not null default true
);

create table locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  city text not null,
  lat double precision,
  lng double precision,
  entry_notes text not null default '',
  gym_notes text not null default '',
  default_capacity int not null default 30
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs(id),
  location_id uuid not null references locations(id),
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  season_start date not null,
  season_end date not null,
  capacity int,
  active boolean not null default true
);

create table price_options (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  kind text not null check (kind in ('season','session','dropin')),
  label text not null,
  amount_cents int not null,
  window_start date,
  window_end date
);

create table session_dates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  play_date date not null,
  status text not null default 'available' check (status in ('available','cancelled')),
  unique (session_id, play_date)
);

create table registrations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id),
  price_option_id uuid not null references price_options(id),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  age_bracket text not null check (age_bracket in ('under18','18-49','50-64','65plus')),
  skill_level text not null,
  amount_cents int not null,
  payment_method text not null check (payment_method in ('stripe','etransfer','manual')),
  status text not null default 'pending_payment'
    check (status in ('pending_payment','paid','cancelled')),
  stripe_checkout_id text,
  etransfer_ref text unique,
  created_at timestamptz not null default now()
);

create table registration_dates (
  registration_id uuid not null references registrations(id) on delete cascade,
  session_date_id uuid not null references session_dates(id),
  primary key (registration_id, session_date_id)
);

create table coaches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null default '',
  phone text not null default ''
);

create table coach_assignments (
  coach_id uuid not null references coaches(id) on delete cascade,
  session_date_id uuid not null references session_dates(id) on delete cascade,
  primary key (coach_id, session_date_id)
);

create table vendors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  business_name text not null,
  contact_email text not null
);

create table vendor_posts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id) on delete cascade,
  title text not null,
  body text not null default '',
  image_url text,
  link_url text,
  status text not null default 'pending_approval'
    check (status in ('draft','pending_approval','approved','archived')),
  created_at timestamptz not null default now()
);

create table profiles (
  user_id uuid primary key,
  role text not null check (role in ('admin','vendor'))
);

create index idx_sessions_program on sessions(program_id);
create index idx_session_dates_session on session_dates(session_id, play_date);
create index idx_registrations_session on registrations(session_id, status);
create index idx_registration_dates_date on registration_dates(session_date_id);

-- Deny-all RLS: all app access uses the service-role key server-side.
do $$ declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
