-- Checks for 0016_contacts.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1','358401234567@tel.purkupro.fi'),('00000000-0000-0000-0000-0000000000c2','mari@firma.ee'),('00000000-0000-0000-0000-0000000000c3','boss@firma.ee');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000c1','C');
insert into profiles (id,company_id,full_name,role,lang) values
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','Oper','worker','et'),
 ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','Mari','mechanic','et'),
 ('00000000-0000-0000-0000-0000000000c3','10000000-0000-0000-0000-0000000000c1','Boss','boss','et');
-- the backfill, as in the migration
update profiles p set
  phone = case when u.email like '%@tel.purkupro.fi' then '+' || split_part(u.email, '@', 1) end,
  email = case when u.email not like '%@tel.purkupro.fi' then u.email end
from auth.users u where u.id = p.id and p.phone is null and p.email is null;
select pg_temp.check((select phone = '+358401234567' and email is null from profiles where full_name = 'Oper'), 'contacts: phone login fills phone');
select pg_temp.check((select email = 'mari@firma.ee' and phone is null from profiles where full_name = 'Mari'), 'contacts: email login fills email');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
set local role authenticated;
select pg_temp.check((select email from profiles where full_name = 'Mari') = 'mari@firma.ee', 'contacts: operator sees colleague email');
update profiles set phone = '+372 5555 1234' where id = '00000000-0000-0000-0000-0000000000c1';
update profiles set phone = '000' where id = '00000000-0000-0000-0000-0000000000c2';
reset role;
select pg_temp.check((select phone from profiles where full_name = 'Oper') = '+372 5555 1234', 'contacts: own phone can be changed');
select pg_temp.check((select phone from profiles where full_name = 'Mari') is null, 'contacts: colleague phone cannot be changed');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
set local role authenticated;
update profiles set phone = '+358 50 1' where id = '00000000-0000-0000-0000-0000000000c2';
reset role;
select pg_temp.check((select phone from profiles where full_name = 'Mari') = '+358 50 1', 'contacts: office can change anyone');
rollback;
