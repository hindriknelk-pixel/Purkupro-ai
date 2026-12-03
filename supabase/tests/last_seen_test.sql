-- Checks for 0012_last_seen.sql.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1','new@p'),('00000000-0000-0000-0000-0000000000f2','dev@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000f1','P');
insert into profiles (id,company_id,full_name,role,is_dev,lang) values
 ('00000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-0000000000f1','Kristjan','mechanic',false,'et'),
 ('00000000-0000-0000-0000-0000000000f2','10000000-0000-0000-0000-0000000000f1','Devon','worker',true,'et');
delete from private.push_config;
insert into private.push_config (url, secret) values ('https://x.test/api/push','sec');
insert into push_subscriptions (endpoint,user_id,company_id,p256dh,auth) values
 ('https://web.push.apple.com/devf','00000000-0000-0000-0000-0000000000f2','10000000-0000-0000-0000-0000000000f1','k','a');
delete from net.calls;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);
set local role authenticated;
select touch_seen();
reset role;
select pg_temp.check((select last_seen is not null and first_seen is not null from profiles where id = '00000000-0000-0000-0000-0000000000f1'), 'last seen: saved on open');
select pg_temp.check((select count(*) from net.calls) = 1, 'last seen: first sign-in sends one notification');
select pg_temp.check((select body->>'body' from net.calls) = 'Kristjan logis rakendusse esimest korda sisse', 'last seen: message in the developer''s language');
select pg_temp.check((select body->'subs'->0->>'endpoint' from net.calls) like '%/devf', 'last seen: goes to the developer');
set local role authenticated;
select touch_seen();
reset role;
select pg_temp.check((select count(*) from net.calls) = 1, 'last seen: no notification on later opens');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
set local role authenticated;
select pg_temp.check((select last_seen is not null from profiles where id = '00000000-0000-0000-0000-0000000000f1'), 'last seen: colleagues can read it');
do $$ begin
  update profiles set last_seen = now() - interval '1 day' where id = '00000000-0000-0000-0000-0000000000f1';
exception when others then null; end $$;
reset role;
rollback;
