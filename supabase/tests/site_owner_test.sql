-- Checks for 0020_site_owner.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b1','boss@p'),('00000000-0000-0000-0000-0000000000b2','op@p'),('00000000-0000-0000-0000-0000000000b3','dev@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000b1','S');
insert into profiles (id,company_id,full_name,role,lang,is_dev) values
 ('00000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-0000000000b1','Boss','boss','et',false),
 ('00000000-0000-0000-0000-0000000000b2','10000000-0000-0000-0000-0000000000b1','Op','worker','et',false),
 ('00000000-0000-0000-0000-0000000000b3','10000000-0000-0000-0000-0000000000b1','Dev','worker','et',true);
insert into sites (id,company_id,name,client_name,created_by) values ('30000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-0000000000b1','Office site','Office client','00000000-0000-0000-0000-0000000000b1');
insert into sites (id,company_id,name,client_name,created_by) values ('30000000-0000-0000-0000-0000000000b4','10000000-0000-0000-0000-0000000000b1','Old site','Old client',null);
insert into sites (id,company_id,name,pending,created_by) values ('30000000-0000-0000-0000-0000000000b2','10000000-0000-0000-0000-0000000000b1','Typed',true,'00000000-0000-0000-0000-0000000000b1');
-- operator
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
set local role authenticated;
update sites set client_name = 'Hacked' where id in ('30000000-0000-0000-0000-0000000000b1','30000000-0000-0000-0000-0000000000b4');
update sites set client_name = 'Filled', pending = false where id = '30000000-0000-0000-0000-0000000000b2';
insert into sites (id,company_id,name,client_name) values ('30000000-0000-0000-0000-0000000000b3','10000000-0000-0000-0000-0000000000b1','Mine','A');
update sites set client_name = 'B' where id = '30000000-0000-0000-0000-0000000000b3';
reset role;
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b1') = 'Office client', 'sites: operator cannot edit an office site');
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b4') = 'Old client', 'sites: operator cannot edit an old site');
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b2') = 'Filled', 'sites: operator fills a missing client');
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b3') = 'B', 'sites: operator edits own site');
-- developer
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b3', true);
set local role authenticated;
update sites set client_name = 'Dev fix' where id = '30000000-0000-0000-0000-0000000000b1';
reset role;
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b1') = 'Dev fix', 'sites: developer edits any site');
-- boss
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
update sites set client_name = 'Boss fix' where id = '30000000-0000-0000-0000-0000000000b3';
reset role;
select pg_temp.check((select client_name from sites where id='30000000-0000-0000-0000-0000000000b3') = 'Boss fix', 'sites: office edits any site');
rollback;
