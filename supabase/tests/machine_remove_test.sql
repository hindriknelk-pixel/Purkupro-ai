-- Checks for 0018_machine_remove.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1','op@p'),('00000000-0000-0000-0000-0000000000e2','me@p'),('00000000-0000-0000-0000-0000000000e3','dev@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000e1','E');
insert into profiles (id,company_id,full_name,role,is_dev,lang) values
 ('00000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1','Op','worker',false,'et'),
 ('00000000-0000-0000-0000-0000000000e2','10000000-0000-0000-0000-0000000000e1','Mech','mechanic',false,'et'),
 ('00000000-0000-0000-0000-0000000000e3','10000000-0000-0000-0000-0000000000e1','Dev','worker',true,'et');
insert into machines (id,company_id,code,name,kind) values ('20000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000e1','M-E1','Toyota','excav');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
set local role authenticated;
do $$ begin update machines set active = false where id = '20000000-0000-0000-0000-0000000000e1'; exception when others then null; end $$;
update machines set kind = 'car' where id = '20000000-0000-0000-0000-0000000000e1';
reset role;
select pg_temp.check((select active from machines where code = 'M-E1'), 'remove: operator cannot remove');
select pg_temp.check((select kind from machines where code = 'M-E1') = 'car', 'remove: operator can still move it to cars');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
set local role authenticated;
update machines set active = false where id = '20000000-0000-0000-0000-0000000000e1';
reset role;
select pg_temp.check(not (select active from machines where code = 'M-E1'), 'remove: mechanic can remove');
update machines set active = true, kind = 'excav' where code = 'M-E1';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e3', true);
set local role authenticated;
update machines set active = false where id = '20000000-0000-0000-0000-0000000000e1';
reset role;
select pg_temp.check(not (select active from machines where code = 'M-E1'), 'remove: developer can remove');
rollback;
