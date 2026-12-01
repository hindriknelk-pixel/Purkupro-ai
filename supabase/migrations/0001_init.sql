-- PurkuPro AI: initial schema
-- Every business table carries company_id, so one database can serve many
-- companies later (subscription product). Row level security keeps each
-- company's data separate.

create extension if not exists pgcrypto;

-- ---------- companies and people ----------
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  business_id text,              -- Y-tunnus
  address text,
  created_at timestamptz not null default now()
);

create type user_role as enum ('worker', 'mechanic', 'boss');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references companies on delete cascade,
  full_name text not null,
  role user_role not null default 'worker',
  lang text not null default 'fi' check (lang in ('fi','et','en','ru')),
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on profiles (company_id);

-- Helpers used by the access rules. security definer so they can read
-- profiles without tripping the profiles policy itself.
create or replace function my_company() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from profiles where id = auth.uid() and active
$$;

create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function is_boss() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'boss' from profiles where id = auth.uid() and active), false)
$$;

-- ---------- sites ----------
create table sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  name text not null,
  client_name text,                 -- null = own work (e.g. Halli)
  client_email text,
  sign_period text not null default 'month' check (sign_period in ('half','month')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on sites (company_id);

-- ---------- machines ----------
create table machines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  code text not null,
  name text not null,
  kind text not null default 'excav' check (kind in ('excav','loader','robot','tool')),
  type text,
  serial text,
  year int,
  hours int not null default 0,
  service_every int not null default 500,
  last_service_hours int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

-- ---------- hours ----------
create table day_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  work_date date not null,
  site_id uuid not null references sites,
  task text not null,
  start_time time not null,
  end_time time not null,
  break_min int not null default 30,
  paid_hours numeric(4,1) not null,
  client_hours numeric(4,1) not null,
  reason text,                       -- why client hours differ: travel / repair / own
  machine_id uuid references machines,
  updated_at timestamptz not null default now(),
  unique (user_id, work_date)
);
create index on day_entries (company_id, work_date);

create table month_submissions (
  company_id uuid not null references companies on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  month date not null,               -- first day of month
  submitted_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- Client sheet (TUNTILAPPU). Rows are copied in when sent, so the signed
-- version can never change afterwards.
create type sheet_status as enum ('sent', 'signed');
create table client_sheets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  site_id uuid not null references sites,
  period_start date not null,
  period_end date not null,
  status sheet_status not null default 'sent',
  sign_token uuid not null default gen_random_uuid() unique,
  rows jsonb not null,               -- [{date, task, hours}]
  machines text[],
  total_hours numeric(5,1) not null,
  sent_at timestamptz not null default now(),
  sent_to text,
  signed_name text,
  signed_at timestamptz,
  signature_png text,                -- data URL
  signature_hash text,               -- sha256 of rows + name + time
  signed_ip text,
  unique (user_id, site_id, period_start)
);

-- ---------- machines: problems, memory, assistant ----------
create type issue_status as enum ('open', 'progress', 'fixed');
create table issues (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  machine_id uuid not null references machines on delete cascade,
  reported_by uuid not null references profiles,
  text text not null,
  severity text not null default 'lim' check (severity in ('ok','lim','stop')),
  photo_path text,
  status issue_status not null default 'open',
  taken_by uuid references profiles,
  fixed_by uuid references profiles,
  fixed_at timestamptz,
  fix_note text,
  created_at timestamptz not null default now()
);
create index on issues (company_id, status);

create table machine_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  machine_id uuid not null references machines on delete cascade,
  author_id uuid not null references profiles,
  text text not null,
  source text not null default 'note' check (source in ('note','fix','ai')),
  created_at timestamptz not null default now()
);

create table ai_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  machine_id uuid not null references machines on delete cascade,
  author_id uuid references profiles,          -- null for the assistant
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

-- ---------- chat ----------
create table chat_rooms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  kind text not null check (kind in ('company','site')),
  site_id uuid references sites,
  name text,
  created_by uuid references profiles,
  created_at timestamptz not null default now()
);
create unique index one_company_room on chat_rooms (company_id) where kind = 'company';

create table chat_members (
  room_id uuid not null references chat_rooms on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  last_read_at timestamptz not null default 'epoch',
  primary key (room_id, user_id)
);

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  room_id uuid not null references chat_rooms on delete cascade,
  author_id uuid not null references profiles,
  text text,
  photo_path text,
  created_at timestamptz not null default now()
);
create index on chat_messages (room_id, created_at);

-- Company chat read markers (company room has no member rows)
create table chat_reads (
  room_id uuid not null references chat_rooms on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create or replace function can_see_room(r uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from chat_rooms cr
    where cr.id = r and cr.company_id = my_company()
      and (cr.kind = 'company' or is_boss()
           or exists (select 1 from chat_members m where m.room_id = r and m.user_id = auth.uid()))
  )
$$;

-- ---------- access rules ----------
alter table companies enable row level security;
alter table profiles enable row level security;
alter table sites enable row level security;
alter table machines enable row level security;
alter table day_entries enable row level security;
alter table month_submissions enable row level security;
alter table client_sheets enable row level security;
alter table issues enable row level security;
alter table machine_notes enable row level security;
alter table ai_messages enable row level security;
alter table chat_rooms enable row level security;
alter table chat_members enable row level security;
alter table chat_messages enable row level security;
alter table chat_reads enable row level security;

create policy "own company" on companies for select using (id = my_company());
create policy "boss edits company" on companies for update using (id = my_company() and is_boss());

create policy "see colleagues" on profiles for select using (company_id = my_company());
create policy "edit own profile" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and company_id = my_company() and role = my_role());
create policy "boss manages people" on profiles for all using (company_id = my_company() and is_boss())
  with check (company_id = my_company() and is_boss());

-- Reference data: everyone reads, office edits. Mechanic may also edit machines.
create policy "read sites" on sites for select using (company_id = my_company());
create policy "boss edits sites" on sites for all using (company_id = my_company() and is_boss())
  with check (company_id = my_company() and is_boss());
create policy "read machines" on machines for select using (company_id = my_company());
create policy "update machines" on machines for update using (company_id = my_company())
  with check (company_id = my_company());   -- operators update hour meter
create policy "boss adds machines" on machines for insert with check (company_id = my_company() and my_role() in ('boss','mechanic'));
create policy "boss deletes machines" on machines for delete using (company_id = my_company() and is_boss());

-- Hours: own rows, office sees all
create policy "own entries" on day_entries for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and company_id = my_company());
create policy "boss reads entries" on day_entries for select using (company_id = my_company() and is_boss());
create policy "own submissions" on month_submissions for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and company_id = my_company());
create policy "boss reads submissions" on month_submissions for select using (company_id = my_company() and is_boss());

create policy "own sheets" on client_sheets for select using (user_id = auth.uid() or (company_id = my_company() and is_boss()));
-- Sheets are created by the send-sheet edge function (it copies the rows
-- from day_entries itself) and signed only by the sign-sheet function.

-- Machines' problems, notes and assistant: whole company
create policy "read issues" on issues for select using (company_id = my_company());
create policy "report issues" on issues for insert with check (company_id = my_company() and reported_by = auth.uid());
create policy "mechanic updates issues" on issues for update using (company_id = my_company() and my_role() in ('mechanic','boss'))
  with check (company_id = my_company() and my_role() in ('mechanic','boss'));
create policy "read notes" on machine_notes for select using (company_id = my_company());
create policy "write notes" on machine_notes for insert with check (company_id = my_company() and author_id = auth.uid());
create policy "read ai" on ai_messages for select using (company_id = my_company());

-- Chat: company room for all, site rooms for members (+office). Only office creates rooms.
create policy "see rooms" on chat_rooms for select using (can_see_room(id));
create policy "office creates rooms" on chat_rooms for insert with check (company_id = my_company() and is_boss());
create policy "office edits rooms" on chat_rooms for update using (company_id = my_company() and is_boss());
create policy "see members" on chat_members for select using (can_see_room(room_id));
create policy "office sets members" on chat_members for insert with check (is_boss() and can_see_room(room_id));
create policy "office removes members" on chat_members for delete using (is_boss() and can_see_room(room_id));
create policy "mark own read" on chat_members for update using (user_id = auth.uid());
create policy "read messages" on chat_messages for select using (can_see_room(room_id));
create policy "post messages" on chat_messages for insert with check (author_id = auth.uid() and company_id = my_company() and can_see_room(room_id));
create policy "own reads" on chat_reads for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Live updates for chat and repairs
alter publication supabase_realtime add table chat_messages, issues;

-- ---------- photos ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
-- files are stored as <company_id>/<random>.jpg
create policy "company reads photos" on storage.objects for select
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = my_company()::text);
create policy "company uploads photos" on storage.objects for insert
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = my_company()::text);

-- ---------- new company room automatically ----------
create or replace function make_company_room() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into chat_rooms (company_id, kind) values (new.id, 'company');
  return new;
end $$;
create trigger company_room after insert on companies for each row execute function make_company_room();
