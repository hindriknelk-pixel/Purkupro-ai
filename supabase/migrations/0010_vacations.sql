-- Vacation applications (Dec 3, idea from Tanel).
-- * Everyone can apply for a vacation: first day, last day and a note.
-- * The office (boss) approves or rejects it in the app. The worker gets a
--   phone notification with the decision.
-- * The office gets a notification when a new application comes in, and
--   reminders before an approved vacation starts. The office chooses the
--   reminder days themselves, as many as they want (e.g. 14 and 1 days before).
-- Reminders are sent every morning at about 8 by a scheduled job (pg_cron).
-- Notifications use the same phone setup as chat (0009_chat_push.sql).

create table vacations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade default my_company(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  start_date date not null,
  end_date date not null,
  note text check (note is null or length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references auth.users on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (end_date - start_date <= 366)
);
create index on vacations (company_id, start_date);
create index on vacations (user_id, start_date);

alter publication supabase_realtime add table vacations;  -- the office's red count updates live

-- How many days before a vacation the office is reminded. 0 = on the first day.
create table vacation_reminder_days (
  company_id uuid not null references companies on delete cascade default my_company(),
  days int not null check (days between 0 and 365),
  primary key (company_id, days)
);

-- Which reminders went out already, so none is sent twice.
create table vacation_reminders_sent (
  vacation_id uuid not null references vacations on delete cascade,
  days int not null,
  sent_at timestamptz not null default now(),
  primary key (vacation_id, days)
);

alter table vacations enable row level security;
alter table vacation_reminder_days enable row level security;
alter table vacation_reminders_sent enable row level security;

revoke all on vacations, vacation_reminder_days, vacation_reminders_sent from authenticated;
grant select on vacations, vacation_reminder_days to authenticated;
-- Applying: only these columns. Status, decisions and cancelling go through the functions below.
grant insert (company_id, user_id, start_date, end_date, note) on vacations to authenticated;
grant insert, delete on vacation_reminder_days to authenticated;

create policy "read vacations" on vacations for select
  using (company_id = my_company() and (user_id = auth.uid() or is_boss()));
create policy "apply for vacation" on vacations for insert
  with check (company_id = my_company() and user_id = auth.uid() and status = 'pending');

create policy "read reminder days" on vacation_reminder_days for select using (company_id = my_company() and is_boss());
create policy "office adds reminder day" on vacation_reminder_days for insert with check (company_id = my_company() and is_boss());
create policy "office removes reminder day" on vacation_reminder_days for delete using (company_id = my_company() and is_boss());

-- Office approves (approve = true) or rejects. A rejected one can be approved
-- later and the other way round, e.g. if plans change.
create or replace function vacation_decide(vac uuid, approve boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v vacations;
begin
  select * into v from vacations where id = vac and company_id = my_company() for update;
  if not found or not is_boss() then raise exception 'no access'; end if;
  if v.status = 'cancelled' then raise exception 'cancelled'; end if;
  update vacations set status = case when approve then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(why), '')
  where id = vac;
end $$;

-- The worker withdraws their own application (before the vacation has started).
create or replace function vacation_cancel(vac uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v vacations;
begin
  select * into v from vacations where id = vac and user_id = auth.uid() and company_id = my_company() for update;
  if not found then raise exception 'no access'; end if;
  if v.status not in ('pending', 'approved') then raise exception 'already closed'; end if;
  if v.start_date <= (now() at time zone 'Europe/Helsinki')::date and v.status = 'approved' then
    raise exception 'already started';
  end if;
  update vacations set status = 'cancelled' where id = vac;
end $$;

revoke execute on function vacation_decide(uuid, boolean, text), vacation_cancel(uuid) from public;
grant execute on function vacation_decide(uuid, boolean, text), vacation_cancel(uuid) to authenticated;

-- ---------- notifications ----------

-- Short texts in the receiver's language.
create or replace function vac_text(lang text, k text) returns text
language sql immutable as $$
  select case coalesce(lang, 'fi')
    when 'et' then case k when 'new' then 'Uus puhkuse taotlus' when 'approved' then 'Puhkus kinnitatud' when 'rejected' then 'Puhkust ei kinnitatud'
                          when 'cancelled' then 'Puhkus tühistatud' when 'soon' then 'Puhkus algab' when 'today' then 'täna' when 'in' then '%s päeva pärast' end
    when 'en' then case k when 'new' then 'New vacation application' when 'approved' then 'Vacation approved' when 'rejected' then 'Vacation not approved'
                          when 'cancelled' then 'Vacation cancelled' when 'soon' then 'Vacation starts' when 'today' then 'today' when 'in' then 'in %s days' end
    when 'ru' then case k when 'new' then 'Новое заявление на отпуск' when 'approved' then 'Отпуск одобрен' when 'rejected' then 'Отпуск не одобрен'
                          when 'cancelled' then 'Отпуск отменён' when 'soon' then 'Отпуск начинается' when 'today' then 'сегодня' when 'in' then 'через %s дн.' end
    else case k when 'new' then 'Uusi lomahakemus' when 'approved' then 'Loma hyväksytty' when 'rejected' then 'Lomaa ei hyväksytty'
                when 'cancelled' then 'Loma peruttu' when 'soon' then 'Loma alkaa' when 'today' then 'tänään' when 'in' then '%s päivän päästä' end
  end
$$;

create or replace function vac_dates(v vacations) returns text
language sql immutable as $$
  select to_char(v.start_date, 'FMDD.FMMM.') || ' – ' || to_char(v.end_date, 'FMDD.FMMM.YYYY')
$$;

-- Sends one notification to the given people's phones (one call per language).
-- days: for reminders, how many days until the vacation starts.
create or replace function vac_push(people uuid[], title_key text, body text, tag text, days int default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config; l record;
begin
  select * into cfg from private.push_config;
  if cfg is null then return; end if;
  for l in
    select p.lang::text as lang,
           jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) as subs
    from push_subscriptions s join profiles p on p.id = s.user_id and p.active
    where s.user_id = any(people)
    group by p.lang
  loop
    perform net.http_post(
      url := cfg.url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
      body := jsonb_build_object('title', vac_text(l.lang, title_key) || case
               when days is null then '' when days = 0 then ' ' || vac_text(l.lang, 'today')
               else ' ' || replace(vac_text(l.lang, 'in'), '%s', days::text) end, 'body', body, 'url', '/vacation', 'tag', tag, 'subs', l.subs));
  end loop;
exception when others then
  return;  -- a notification problem must never stop the change itself
end $$;

create or replace function office_of(company uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from profiles where company_id = company and active and role = 'boss'
$$;

create or replace function notify_vacation() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select full_name into who from profiles where id = new.user_id;
  if tg_op = 'INSERT' then
    -- new application: tell the office
    perform vac_push(array(select unnest(office_of(new.company_id)) except select new.user_id),
                     'new', coalesce(who, '?') || ': ' || vac_dates(new), 'vac-' || new.id);
  elsif new.status is distinct from old.status then
    if new.status in ('approved', 'rejected') and new.decided_by is distinct from new.user_id then
      -- decision: tell the worker
      perform vac_push(array[new.user_id], new.status,
                       vac_dates(new) || coalesce(' · ' || new.decision_note, ''), 'vac-' || new.id);
    elsif new.status = 'cancelled' and old.status = 'approved' then
      -- worker withdrew an approved vacation: tell the office
      perform vac_push(array(select unnest(office_of(new.company_id)) except select new.user_id),
                       'cancelled', coalesce(who, '?') || ': ' || vac_dates(new), 'vac-' || new.id);
    end if;
  end if;
  return new;
end $$;

create trigger vacation_push after insert or update on vacations for each row execute function notify_vacation();

-- Every morning: remind the office of approved vacations that start in N days,
-- for each N the office chose. Safe to run more than once a day.
create or replace function send_vacation_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; today date := (now() at time zone 'Europe/Helsinki')::date; n int := 0;
begin
  for r in
    select v.*, d.days, p.full_name
    from vacations v
    join vacation_reminder_days d on d.company_id = v.company_id and v.start_date - today = d.days
    join profiles p on p.id = v.user_id
    where v.status = 'approved'
      and not exists (select 1 from vacation_reminders_sent s where s.vacation_id = v.id and s.days = d.days)
  loop
    insert into vacation_reminders_sent (vacation_id, days) values (r.id, r.days);
    perform vac_push(office_of(r.company_id), 'soon',
      coalesce(r.full_name, '?') || ': ' || to_char(r.start_date, 'FMDD.FMMM.') || ' – ' || to_char(r.end_date, 'FMDD.FMMM.YYYY'),
      'vac-soon-' || r.id || '-' || r.days, r.days);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function send_vacation_reminders(), vac_push(uuid[], text, text, text, int), office_of(uuid) from public, authenticated;

-- Default reminders for every company: 14 days and 1 day before. The office can change these in the app.
insert into vacation_reminder_days (company_id, days)
select c.id, v.d from companies c cross join (values (14), (1)) as v(d)
on conflict do nothing;
create or replace function default_vacation_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into vacation_reminder_days (company_id, days) values (new.id, 14), (new.id, 1) on conflict do nothing;
  return new;
end $$;
create trigger vacation_reminder_defaults after insert on companies for each row execute function default_vacation_reminders();

-- Daily job at 06:00 UTC (8:00 in winter, 9:00 in summer in Finland).
do $$ begin
  create extension if not exists pg_cron;
exception when others then raise notice 'pg_cron is not available here: turn on Cron under Integrations, then run the last line again';
end $$;
do $$ begin
  perform cron.schedule('vacation-reminders', '0 6 * * *', 'select public.send_vacation_reminders()');
exception when others then raise notice 'could not schedule the reminder job: %', sqlerrm;
end $$;
