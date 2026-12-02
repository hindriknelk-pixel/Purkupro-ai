-- Phone notifications for new chat messages (Dec 2).
-- Each phone that allows notifications saves its push address here. When a
-- message is written, the database asks the app's server (/api/push on
-- Vercel) to notify everyone in that chat except the writer.

do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then raise notice 'pg_net is not available here';
end $$;

create table push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  company_id uuid not null references companies on delete cascade default my_company(),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on push_subscriptions (user_id);
alter table push_subscriptions enable row level security;
grant select, insert, update, delete on push_subscriptions to authenticated;
create policy "own push" on push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and company_id = my_company());

-- Where to send and the shared secret. Not reachable from the app.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.push_config (
  id boolean primary key default true check (id),
  url text not null,
  secret text not null
);
-- RLS on with no policies: only the table owner (the trigger below, which is
-- security definer) and the SQL editor can read it.
alter table private.push_config enable row level security;

create or replace function notify_chat_message() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config; room chat_rooms; who text; subs jsonb;
begin
  select * into cfg from private.push_config;
  if cfg is null then return new; end if;
  select * into room from chat_rooms where id = new.room_id;
  select full_name into who from profiles where id = new.author_id;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]')
    into subs
  from push_subscriptions s
  join profiles p on p.id = s.user_id and p.active and p.company_id = room.company_id
  where s.user_id <> new.author_id
    and (room.kind = 'company' or p.role = 'boss'
         or exists (select 1 from chat_members m where m.room_id = room.id and m.user_id = s.user_id));
  if jsonb_array_length(subs) = 0 then return new; end if;
  perform net.http_post(
    url := cfg.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
    body := jsonb_build_object(
      'title', coalesce(nullif(room.name, ''), 'PurkuPro'),
      'body', coalesce(who, '?') || ': ' || coalesce(left(new.text, 140), '📷'),
      'url', '/chat/' || room.id,
      'tag', 'chat-' || room.id,
      'subs', subs)
  );
  return new;
exception when others then
  return new;  -- a notification problem must never stop the message
end $$;

drop trigger if exists chat_push on chat_messages;
create trigger chat_push after insert on chat_messages for each row execute function notify_chat_message();
