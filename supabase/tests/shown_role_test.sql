-- Checks for 0017_shown_role.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1','d@p'),('00000000-0000-0000-0000-0000000000d2','o@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000d1','D');
insert into profiles (id,company_id,full_name,role,is_dev,lang) values
 ('00000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','Dev','boss',true,'et'),
 ('00000000-0000-0000-0000-0000000000d2','10000000-0000-0000-0000-0000000000d1','Op','worker',false,'et');
update profiles set shown_role = case when is_dev then 'worker'::user_role else role end where shown_role is null and company_id = '10000000-0000-0000-0000-0000000000d1';
select pg_temp.check((select shown_role from profiles where full_name = 'Dev') = 'worker', 'shown role: developer shows as operator');
select pg_temp.check((select shown_role from profiles where full_name = 'Op') = 'worker', 'shown role: others show their role');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
set local role authenticated;
select dev_set_role('mechanic');
reset role;
select pg_temp.check((select role = 'mechanic' and shown_role = 'worker' from profiles where full_name = 'Dev'), 'shown role: dev switch stays private');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', true);
set local role authenticated;
update profiles set shown_role = 'boss' where id = '00000000-0000-0000-0000-0000000000d2';
reset role;
select pg_temp.check((select shown_role from profiles where full_name = 'Op') = 'worker', 'shown role: operator cannot promote themselves');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
set local role authenticated;
update profiles set shown_role = 'boss' where id = '00000000-0000-0000-0000-0000000000d1';
reset role;
select pg_temp.check((select shown_role from profiles where full_name = 'Dev') = 'boss', 'shown role: developer can set their own');
rollback;
