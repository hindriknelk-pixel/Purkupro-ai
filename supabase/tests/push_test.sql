-- Checks for 0009_chat_push.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000f1','a@p'),('00000000-0000-0000-0000-0000000000f2','b@p'),('00000000-0000-0000-0000-0000000000f3','boss@p'),('00000000-0000-0000-0000-0000000000f4','c@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000f1','P');
insert into profiles (id,company_id,full_name,role) values
 ('00000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-0000000000f1','Anna','worker'),
 ('00000000-0000-0000-0000-0000000000f2','10000000-0000-0000-0000-0000000000f1','Bert','worker'),
 ('00000000-0000-0000-0000-0000000000f3','10000000-0000-0000-0000-0000000000f1','Boss','boss'),
 ('00000000-0000-0000-0000-0000000000f4','10000000-0000-0000-0000-0000000000f1','Cecil','worker');
insert into chat_rooms (id,company_id,kind,name) values ('40000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-0000000000f1','site','Kerava');
insert into chat_members values ('40000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f1'),('40000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2');
insert into private.push_config (url, secret) values ('https://x.test/api/push','sec');
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- each person saves their phone
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1'); insert into push_subscriptions (endpoint,p256dh,auth) values ('https://fcm.googleapis.com/a','k','a'); reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2'); insert into push_subscriptions (endpoint,p256dh,auth) values ('https://web.push.apple.com/b','k','a');
select pg_temp.check((select count(*) from push_subscriptions) = 1, 'people see only their own phones');
do $$ begin perform * from private.push_config; raise exception 'FAILED: app can read the push secret'; exception when insufficient_privilege then raise notice 'ok: app cannot read the push secret'; end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f3'); insert into push_subscriptions (endpoint,p256dh,auth) values ('https://web.push.apple.com/boss','k','a'); reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f4'); insert into push_subscriptions (endpoint,p256dh,auth) values ('https://web.push.apple.com/c','k','a'); reset role;

-- Anna writes in the site chat
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
insert into chat_messages (company_id,room_id,author_id,text) values ('10000000-0000-0000-0000-0000000000f1','40000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f1','Need diesel');
reset role;
select pg_temp.check((select count(*) from net.calls) = 1, 'one notification call per message');
select pg_temp.check((select jsonb_array_length(body->'subs') from net.calls) = 2, 'site chat: member and office notified, not the writer or outsiders');
select pg_temp.check((select body->>'body' from net.calls) = 'Anna: Need diesel' and (select headers->>'x-push-secret' from net.calls) = 'sec', 'text, name and secret sent');
select pg_temp.check(not exists (select 1 from net.calls, jsonb_array_elements(body->'subs') s where s->>'endpoint' like '%/a' or s->>'endpoint' like '%/c'), 'writer and non-member skipped');

-- company chat reaches everyone but the writer
delete from net.calls;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
insert into chat_messages (company_id,room_id,author_id,text) select '10000000-0000-0000-0000-0000000000f1', id, '00000000-0000-0000-0000-0000000000f2', 'Hi all' from chat_rooms where company_id='10000000-0000-0000-0000-0000000000f1' and kind='company';
reset role;
select pg_temp.check((select jsonb_array_length(body->'subs') from net.calls) = 3, 'company chat: everyone else notified');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
select pg_temp.check((select count(*) from push_subscriptions) = 1, 'still only own phone visible');
reset role;
rollback;
