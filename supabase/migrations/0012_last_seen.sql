-- "Last seen" on the People page, and a phone notification to developers when
-- someone opens the app for the first time (Dec 3). The app calls touch_seen()
-- when it opens and every few minutes while it is on screen.

alter table profiles add column if not exists last_seen timestamptz;
alter table profiles add column if not exists first_seen timestamptz;

-- People who already signed in before this change don't count as "first time".
update profiles p set first_seen = coalesce(p.first_seen, u.last_sign_in_at), last_seen = coalesce(p.last_seen, u.last_sign_in_at)
from auth.users u where u.id = p.id and u.last_sign_in_at is not null;

create or replace function touch_seen() returns void
language plpgsql security definer set search_path = public, private as $$
declare me profiles; cfg private.push_config; l text; subs jsonb;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then return; end if;
  update profiles set last_seen = now(), first_seen = coalesce(first_seen, now()) where id = me.id;
  if me.first_seen is not null then return; end if;

  -- First time: tell the company's developers, each in their own language.
  begin
    select * into cfg from private.push_config;
    if cfg is null then return; end if;
    for l in select distinct p.lang from profiles p join push_subscriptions s on s.user_id = p.id
             where p.company_id = me.company_id and p.active and p.is_dev and p.id <> me.id loop
      select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]') into subs
      from push_subscriptions s join profiles p on p.id = s.user_id
      where p.company_id = me.company_id and p.active and p.is_dev and p.id <> me.id and p.lang = l;
      perform net.http_post(
        url := cfg.url,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret),
        body := jsonb_build_object(
          'title', 'PurkuPro',
          'body', me.full_name || case l
            when 'fi' then ' kirjautui sovellukseen ensimmäistä kertaa'
            when 'et' then ' logis rakendusse esimest korda sisse'
            when 'ru' then ' впервые вошёл в приложение'
            else ' signed in to the app for the first time' end,
          'url', '/people', 'tag', 'first-' || me.id, 'subs', subs));
    end loop;
  exception when others then
    return;  -- a notification problem must never stop the app
  end;
end $$;

revoke all on function touch_seen() from public;
grant execute on function touch_seen() to authenticated;
