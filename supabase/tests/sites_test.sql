-- Checks for 0005_typed_sites.sql: workers type a new site, office completes it.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000b5','boss@s'),('00000000-0000-0000-0000-0000000000c5','lab@s');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000c5','S');
insert into profiles (id,company_id,full_name,role) values
 ('00000000-0000-0000-0000-0000000000b5','10000000-0000-0000-0000-0000000000c5','Boss','boss'),
 ('00000000-0000-0000-0000-0000000000c5','10000000-0000-0000-0000-0000000000c5','Lab','laborer');
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema public to authenticated;
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c5');
insert into sites (company_id,name,pending) values ('10000000-0000-0000-0000-0000000000c5','Tikkurila koulu',true) returning id \gset
select pg_temp.check((select created_by::text from sites where name = 'Tikkurila koulu') = '00000000-0000-0000-0000-0000000000c5', 'worker types a new site');
insert into day_entries (company_id,user_id,work_date,site_id,task,start_time,end_time,paid_hours,client_hours) values
 ('10000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-0000000000c5','2026-12-02',:'id','purku','07:00','15:30',8,8);
select pg_temp.check((select count(*) from day_entries where site_id = :'id') = 1, 'worker logs a day on the typed site');
do $$ begin
  begin
    insert into sites (company_id,name) values ('10000000-0000-0000-0000-0000000000c5','Client X');
    raise exception 'FAILED: worker added a finished site';
  exception when insufficient_privilege then raise notice 'ok: worker cannot add a finished site'; end;
end $$;
update sites set pending = false, client_name = 'Hacked' where name = 'Tikkurila koulu';
reset role;
select pg_temp.check((select pending and client_name is null from sites where name = 'Tikkurila koulu'), 'worker cannot set the client');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b5');
update sites set pending = false, client_name = 'Vantaan kaupunki', client_email = 'x@vantaa.fi' where name = 'Tikkurila koulu';
reset role;
select pg_temp.check((select not pending and client_name = 'Vantaan kaupunki' from sites where name = 'Tikkurila koulu'), 'office fills in the client');
rollback;
