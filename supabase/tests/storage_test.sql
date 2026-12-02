-- Checks for 0007_storage.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000d1','mech@s'),('00000000-0000-0000-0000-0000000000d2','op@s'),('00000000-0000-0000-0000-0000000000d3','lab@s'),('00000000-0000-0000-0000-0000000000d4','other@s');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000d1','S'),('10000000-0000-0000-0000-0000000000d2','Other');
insert into profiles (id,company_id,full_name,role) values
 ('00000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','Mech','mechanic'),
 ('00000000-0000-0000-0000-0000000000d2','10000000-0000-0000-0000-0000000000d1','Op','worker'),
 ('00000000-0000-0000-0000-0000000000d3','10000000-0000-0000-0000-0000000000d1','Lab','laborer'),
 ('00000000-0000-0000-0000-0000000000d4','10000000-0000-0000-0000-0000000000d2','Oth','mechanic');
insert into stock_items (id,company_id,name,unit,qty,min_qty) values
 ('20000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','Blue grease','tube',10,3);
insert into machines (id,company_id,code,name,kind) values ('30000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','K1','Hitachi','excav');
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;

-- operator
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
select pg_temp.check((select count(*) from stock_items) = 1, 'operator sees storage');
select pg_temp.check(stock_move('20000000-0000-0000-0000-0000000000d1','take',2,'30000000-0000-0000-0000-0000000000d1','greased boom') = 8, 'operator takes 2 tubes, 8 left');
select pg_temp.check((select qty from stock_items) = 8 and (select count(*) from stock_moves) = 1, 'amount and log updated');
select pg_temp.check(pg_temp.fails($q$select stock_move('20000000-0000-0000-0000-0000000000d1','add',50)$q$), 'operator cannot restock');
select pg_temp.check(pg_temp.fails($q$select stock_move('20000000-0000-0000-0000-0000000000d1','take',-5)$q$), 'operator cannot take a negative amount');
select pg_temp.check(pg_temp.fails($q$update stock_items set qty = 100$q$), 'operator cannot edit amount directly');
select pg_temp.check(pg_temp.fails($q$insert into stock_items (name,unit) values ('x','l')$q$), 'operator cannot add items');
select pg_temp.check(pg_temp.fails($q$insert into stock_moves (company_id,item_id,user_id,kind,amount) values ('10000000-0000-0000-0000-0000000000d1','20000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2','add',9)$q$), 'nobody writes the log directly');
reset role;

-- regular worker
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d3');
select pg_temp.check((select count(*) from stock_items) = 0, 'regular worker does not see storage');
select pg_temp.check(pg_temp.fails($q$select stock_move('20000000-0000-0000-0000-0000000000d1','take',1)$q$), 'regular worker cannot take');
reset role;

-- other company
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d4');
select pg_temp.check((select count(*) from stock_items) = 0 and (select count(*) from stock_moves) = 0, 'other company sees nothing');
select pg_temp.check(pg_temp.fails($q$select stock_move('20000000-0000-0000-0000-0000000000d1','add',1)$q$), 'other company cannot change it');
reset role;

-- mechanic
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check(stock_move('20000000-0000-0000-0000-0000000000d1','add',12) = 20, 'mechanic restocks 12, 20 now');
select pg_temp.check(stock_move('20000000-0000-0000-0000-0000000000d1','count',17) = 17, 'mechanic corrects the count to 17');
update stock_items set min_qty = 5, name = 'Blue grease 400g';
insert into stock_items (name,unit,min_qty) values ('Chain oil','l',10);
select pg_temp.check((select count(*) from stock_items) = 2 and (select min_qty from stock_items where unit='tube') = 5, 'mechanic edits and adds items');
select pg_temp.check((select qty from stock_items where name='Chain oil') is null, 'new item starts not counted');
select pg_temp.check((select count(*) from stock_moves) = 3, 'mechanic sees the whole log');
reset role;
rollback;
-- 0008: a work car can be added and reported like a machine.
begin;
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000e1','Cars');
insert into machines (company_id,code,name,kind,hours,service_every,inspection_due) values ('10000000-0000-0000-0000-0000000000e1','C-1','Toyota','car',120000,15000,'2027-03-01');
do $$ begin if (select count(*) from machines where kind='car') <> 1 then raise exception 'FAILED: work car'; end if; raise notice 'ok: work car is saved with inspection date'; end $$;
rollback;
