-- Checks for 0014_car_users.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000c1','boss@c'),('00000000-0000-0000-0000-0000000000c2','mech@c'),('00000000-0000-0000-0000-0000000000c3','adder@c'),('00000000-0000-0000-0000-0000000000c4','user@c'),('00000000-0000-0000-0000-0000000000c5','other@c'),('00000000-0000-0000-0000-0000000000c6','user2@c');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000c1','C');
insert into profiles (id,company_id,full_name,role) values
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','Boss','boss'),
 ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','Mech','mechanic'),
 ('00000000-0000-0000-0000-0000000000c3','10000000-0000-0000-0000-0000000000c1','Adder','worker'),
 ('00000000-0000-0000-0000-0000000000c4','10000000-0000-0000-0000-0000000000c1','User','worker'),
 ('00000000-0000-0000-0000-0000000000c5','10000000-0000-0000-0000-0000000000c1','Other op','worker'),
 ('00000000-0000-0000-0000-0000000000c6','10000000-0000-0000-0000-0000000000c1','User2','worker');
-- An older car with a single driver, from before this change.
insert into machines (id,company_id,code,name,kind,hours,driver_id) values
 ('30000000-0000-0000-0000-0000000000c9','10000000-0000-0000-0000-0000000000c1','C-OLD','Ford','car',1000,'00000000-0000-0000-0000-0000000000c4'),
 ('30000000-0000-0000-0000-0000000000c8','10000000-0000-0000-0000-0000000000c1','M-1','Hitachi','excav',10,null);
insert into car_users (machine_id,user_id,company_id) select id, driver_id, company_id from machines where driver_id is not null on conflict do nothing;
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;

select pg_temp.check((select count(*) from car_users) = 1, 'old driver becomes a car user');

-- operator adds a car and gives it two users
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
insert into machines (id,company_id,code,name,kind,hours) values ('30000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','C-1','Toyota','car',5000);
select pg_temp.check((select created_by from machines where code='C-1') = '00000000-0000-0000-0000-0000000000c3', 'car remembers who added it');
insert into car_users (machine_id,user_id,company_id) values ('30000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c4','10000000-0000-0000-0000-0000000000c1'),('30000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c6','10000000-0000-0000-0000-0000000000c1');
select pg_temp.check((select count(*) from car_users where machine_id='30000000-0000-0000-0000-0000000000c1') = 2, 'adder gives the car two users');
update machines set hours = 5100 where code='C-1';
select pg_temp.check((select hours from machines where code='C-1') = 5100, 'adder can change the car');
select pg_temp.check(pg_temp.fails($q$insert into machines (company_id,code,name,kind,created_by) values ('10000000-0000-0000-0000-0000000000c1','C-X','Fake','car','00000000-0000-0000-0000-0000000000c1')$q$), 'cannot add a car in someone else''s name');
reset role;

-- a car user
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c4');
update machines set hours = 5200 where code='C-1';
update machines set hours = 1100 where code='C-OLD';
select pg_temp.check((select hours from machines where code='C-1') = 5200 and (select hours from machines where code='C-OLD') = 1100, 'car users can change their cars');
reset role;

-- another operator
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c5');
update machines set hours = 1 where kind = 'car';
select pg_temp.check((select count(*) from machines where kind='car' and hours = 1) = 0, 'other operator cannot change a car');
select pg_temp.check(pg_temp.fails($q$insert into car_users (machine_id,user_id,company_id) values ('30000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c5','10000000-0000-0000-0000-0000000000c1')$q$), 'other operator cannot add themselves as a user');
delete from car_users;
select pg_temp.check((select count(*) from car_users) = 3, 'other operator cannot remove users');
update machines set hours = 11 where code='M-1';
select pg_temp.check((select hours from machines where code='M-1') = 11, 'machines keep the old rule');
reset role;

-- mechanic and office
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
update machines set service_every = 20000 where code='C-1';
select pg_temp.check((select service_every from machines where code='C-1') = 20000, 'mechanic can change any car');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
delete from car_users where user_id = '00000000-0000-0000-0000-0000000000c6';
update machines set inspection_due = '2027-05-01' where code='C-OLD';
select pg_temp.check((select count(*) from car_users) = 2 and (select inspection_due from machines where code='C-OLD') = '2027-05-01', 'office can change any car and its users');
reset role;
rollback;
