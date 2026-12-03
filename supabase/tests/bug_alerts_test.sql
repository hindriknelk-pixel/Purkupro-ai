-- Checks for 0011_bug_alerts.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1','w@p'),('00000000-0000-0000-0000-0000000000e2','dev@p'),('00000000-0000-0000-0000-0000000000e3','o@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000e1','P');
insert into profiles (id,company_id,full_name,role,is_dev) values
 ('00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1','Walter','laborer',false),
 ('00000000-0000-0000-0000-0000000000e2','10000000-0000-0000-0000-0000000000e1','Devon','worker',true),
 ('00000000-0000-0000-0000-0000000000e3','10000000-0000-0000-0000-0000000000e1','Olga','mechanic',false);
insert into private.push_config (url, secret) values ('https://x.test/api/push','sec');
insert into push_subscriptions (endpoint,user_id,company_id,p256dh,auth) values
 ('https://web.push.apple.com/dev','00000000-0000-0000-0000-0000000000e2','10000000-0000-0000-0000-0000000000e1','k','a'),
 ('https://web.push.apple.com/olga','00000000-0000-0000-0000-0000000000e3','10000000-0000-0000-0000-0000000000e1','k','a');
delete from net.calls;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
set local role authenticated;
insert into bug_reports (page, text, app_role) values ('/chat', 'Screen went black', 'laborer');
reset role;
select pg_temp.check((select count(*) from net.calls) = 1, 'bug report: one call to the server');
select pg_temp.check((select url from net.calls) = 'https://x.test/api/bug', 'bug report: goes to /api/bug');
select pg_temp.check((select body->>'who' from net.calls) = 'Walter' and (select body->>'text' from net.calls) = 'Screen went black', 'bug report: name and text sent');
select pg_temp.check((select jsonb_array_length(body->'subs') from net.calls) = 1 and (select body->'subs'->0->>'endpoint' from net.calls) like '%/dev', 'bug report: only developers notified');
rollback;
