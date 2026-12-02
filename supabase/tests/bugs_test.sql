-- Checks for 0006_bug_reports.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a7','dev@b'),('00000000-0000-0000-0000-0000000000b7','lab@b'),('00000000-0000-0000-0000-0000000000c7','op@b');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000b7','B');
insert into profiles (id,company_id,full_name,role,is_dev) values
 ('00000000-0000-0000-0000-0000000000a7','10000000-0000-0000-0000-0000000000b7','Dev','worker',true),
 ('00000000-0000-0000-0000-0000000000b7','10000000-0000-0000-0000-0000000000b7','Lab','laborer',false),
 ('00000000-0000-0000-0000-0000000000c7','10000000-0000-0000-0000-0000000000b7','Op','worker',false);
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema public to authenticated;
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b7');
insert into bug_reports (page,text) values ('/today','Save button does nothing') returning id \gset
select pg_temp.check((select count(*) from bug_reports) = 1, 'worker sends a bug report and sees it');
update bug_reports set status = 'fixed';
reset role;
select pg_temp.check((select status from bug_reports where id = :'id') = 'open', 'worker cannot close a report');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c7');
select pg_temp.check((select count(*) from bug_reports) = 0, 'others do not see a colleague''s report');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a7');
select pg_temp.check((select count(*) from bug_reports) = 1, 'developer sees all reports');
update bug_reports set status = 'fixed', note = 'PR #20';
reset role;
select pg_temp.check((select status from bug_reports where id = :'id') = 'fixed', 'developer marks a report fixed');
rollback;
