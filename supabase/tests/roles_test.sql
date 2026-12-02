-- Checks for 0003_roles.sql: regular workers, adding machines, developer switch.
begin;
insert into auth.users values
 ('00000000-0000-0000-0000-0000000000d1','dev@a'),('00000000-0000-0000-0000-0000000000e1','op@a'),
 ('00000000-0000-0000-0000-0000000000f1','lab@a');
insert into companies (id,name) values ('10000000-0000-0000-0000-00000000000a','A');
insert into profiles (id,company_id,full_name,role,is_dev) values
 ('00000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-00000000000a','Dev','boss',true),
 ('00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-00000000000a','Op','worker',false),
 ('00000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-00000000000a','Lab','laborer',false);
insert into sites (id,company_id,name) values ('20000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a','Halli');
insert into machines (id,company_id,code,name) values ('30000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a','PP-01','Volvo');
insert into issues (company_id,machine_id,reported_by,text) values
 ('10000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000e1','leak');
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema public to authenticated;

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- regular worker
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check((select count(*) from machines) = 0, 'regular worker sees no machines');
select pg_temp.check((select count(*) from issues) = 0, 'regular worker sees no repairs');
insert into day_entries (company_id,user_id,work_date,site_id,task,start_time,end_time,paid_hours,client_hours) values
 ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000f1','2026-12-01','20000000-0000-0000-0000-00000000000a','purku','07:00','15:30',8,8);
select pg_temp.check((select count(*) from day_entries) = 1, 'regular worker logs own hours');
do $$ begin
  begin
    insert into machines (company_id,code,name) values ('10000000-0000-0000-0000-00000000000a','X','X');
    raise exception 'FAILED: regular worker added a machine';
  exception when insufficient_privilege then raise notice 'ok: regular worker cannot add machines'; end;
  begin
    perform dev_set_role('boss');
    raise exception 'FAILED: non-developer switched role';
  exception when raise_exception then
    if sqlerrm like 'FAILED%' then raise; end if;
    raise notice 'ok: non-developer cannot switch role';
  end;
end $$;
do $$ begin
  update profiles set is_dev = true where id = auth.uid();
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.check((select not is_dev from profiles where full_name = 'Lab'), 'nobody makes themselves a developer');

-- operator adds a machine
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
insert into machines (company_id,code,name) values ('10000000-0000-0000-0000-00000000000a','PP-02','Kubota');
select pg_temp.check((select count(*) from machines) = 2, 'operator adds a machine');
select pg_temp.check((select count(*) from issues) = 1, 'operator sees repairs');
reset role;

-- developer switches role and back
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select dev_set_role('laborer');
select pg_temp.check((select count(*) from machines) = 0, 'developer as regular worker sees no machines');
select dev_set_role('worker');
select pg_temp.check((select count(*) from day_entries) = 0, 'developer as operator sees no colleague hours');
select dev_set_role('boss');
select pg_temp.check((select count(*) from day_entries) = 1, 'developer back as office sees all hours');
reset role;
rollback;
