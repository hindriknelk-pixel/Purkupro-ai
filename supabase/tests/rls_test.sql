-- Access rule checks. Run against a database with the migration applied
-- (tests/run_local.sh does this in a throwaway Postgres). Every check raises on failure.
begin;
insert into auth.users values
 ('00000000-0000-0000-0000-0000000000b1','boss@a'),('00000000-0000-0000-0000-0000000000a1','w1@a'),
 ('00000000-0000-0000-0000-0000000000a2','w2@a'),('00000000-0000-0000-0000-0000000000a3','mech@a'),
 ('00000000-0000-0000-0000-0000000000c1','w@b');
insert into companies (id,name) values ('10000000-0000-0000-0000-00000000000a','A'),('10000000-0000-0000-0000-00000000000b','B');
insert into profiles (id,company_id,full_name,role) values
 ('00000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-00000000000a','Boss','boss'),
 ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-00000000000a','W1','worker'),
 ('00000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-00000000000a','W2','worker'),
 ('00000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-00000000000a','Mech','mechanic'),
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-00000000000b','WB','worker');
insert into sites (id,company_id,name,client_name) values
 ('20000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a','Site A','Client'),
 ('20000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-00000000000b','Site B','Client');
insert into machines (id,company_id,code,name) values
 ('30000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a','PP-01','Volvo'),
 ('30000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-00000000000b','B-01','Cat');
insert into day_entries (company_id,user_id,work_date,site_id,task,start_time,end_time,paid_hours,client_hours) values
 ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a2','2026-11-02','20000000-0000-0000-0000-00000000000a','purku','07:00','15:30',8,8);
insert into chat_rooms (id,company_id,kind,name) values ('40000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-00000000000a','site','Site A chat');
insert into chat_members values ('40000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a2');
grant usage on schema public, auth, storage to authenticated;
grant all on all tables in schema public to authenticated;
grant all on all tables in schema storage to authenticated;

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

-- worker W1 in company A
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.check((select count(*) from companies) = 1, 'worker sees only own company');
select pg_temp.check((select count(*) from machines) = 1, 'worker sees only own company machines');
select pg_temp.check((select count(*) from sites) = 1, 'worker sees only own company sites');
select pg_temp.check((select count(*) from day_entries) = 0, 'worker cannot see a colleague''s hours');
select pg_temp.check((select count(*) from chat_rooms) = 1, 'worker sees company chat but not a site chat he is not in');
insert into day_entries (company_id,user_id,work_date,site_id,task,start_time,end_time,paid_hours,client_hours) values
 ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1','2026-11-03','20000000-0000-0000-0000-00000000000a','purku','07:00','15:30',8,8);
select pg_temp.check((select count(*) from day_entries) = 1, 'worker logs own day');
update machines set hours = 7500;
select pg_temp.check((select hours from machines) = 7500, 'worker updates hour meter');
insert into issues (company_id,machine_id,reported_by,text) values ('10000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1','leak');
update issues set status = 'fixed';
select pg_temp.check((select status from issues) = 'open', 'worker cannot mark a repair fixed');
insert into chat_messages (company_id,room_id,author_id,text) select company_id,id,'00000000-0000-0000-0000-0000000000a1','hei' from chat_rooms where kind='company';
select pg_temp.check((select count(*) from chat_messages) = 1, 'worker writes in company chat');
do $$ begin
  begin
    insert into chat_rooms (company_id,kind,name) values ('10000000-0000-0000-0000-00000000000a','site','x');
    raise exception 'FAILED: worker created a site chat';
  exception when insufficient_privilege then raise notice 'ok: worker cannot start a site chat';
  end;
  begin
    insert into day_entries (company_id,user_id,work_date,site_id,task,start_time,end_time,paid_hours,client_hours) values
     ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a2','2026-11-04','20000000-0000-0000-0000-00000000000a','purku','07:00','15:30',8,8);
    raise exception 'FAILED: worker logged hours for someone else';
  exception when insufficient_privilege then raise notice 'ok: worker cannot log hours for a colleague';
  end;
  begin
    update profiles set role = 'boss' where id = auth.uid();
    if (select role from profiles where id = auth.uid()) = 'boss' then raise exception 'FAILED: worker made himself boss'; end if;
    raise notice 'ok: worker cannot make himself boss';
  exception when insufficient_privilege then raise notice 'ok: worker cannot make himself boss';
  end;
end $$;
reset role;

-- worker W2 is a member of the site chat
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check((select count(*) from chat_rooms) = 2, 'member sees the site chat');
reset role;

-- mechanic fixes
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
update issues set status = 'fixed', fix_note = 'new hose';
select pg_temp.check((select status from issues) = 'fixed', 'mechanic marks repair fixed');
reset role;

-- office
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.check((select count(*) from day_entries) = 2, 'office sees everyone''s hours');
select pg_temp.check((select count(*) from chat_rooms) = 2, 'office sees all chats');
-- the app inserts and reads back in one statement, so use returning
insert into chat_rooms (company_id,kind,name) values ('10000000-0000-0000-0000-00000000000a','site','New') returning id;
select pg_temp.check((select count(*) from chat_rooms) = 3, 'office sees the new site chat');
reset role;

-- company B worker sees nothing of A
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.check((select count(*) from issues) = 0, 'other company sees no repairs');
select pg_temp.check((select count(*) from chat_messages) = 0, 'other company sees no chat');
select pg_temp.check((select count(*) from profiles) = 1, 'other company sees no people');
reset role;
rollback;
