-- New problem reports go to the app's server (/api/bug on Vercel), which opens
-- a GitHub issue for the developer to fix and notifies developers' phones.
-- Uses the same address and secret as chat notifications (0009).

create or replace function notify_bug_report() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config; who text; subs jsonb;
begin
  select * into cfg from private.push_config;
  if cfg is null then return new; end if;
  select full_name into who from profiles where id = new.user_id;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]')
    into subs
  from push_subscriptions s
  join profiles p on p.id = s.user_id and p.active and p.company_id = new.company_id and p.is_dev
  where s.user_id <> new.user_id;
  perform net.http_post(
    url := regexp_replace(cfg.url, '/api/push$', '/api/bug'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
    body := jsonb_build_object(
      'id', new.id, 'who', coalesce(who, '?'), 'role', new.app_role, 'page', new.page,
      'text', left(new.text, 4000), 'device', new.device, 'photo', new.photo_path is not null,
      'created_at', new.created_at, 'subs', subs)
  );
  return new;
exception when others then
  return new;  -- a problem here must never stop the report being saved
end $$;

drop trigger if exists bug_alert on bug_reports;
create trigger bug_alert after insert on bug_reports for each row execute function notify_bug_report();
