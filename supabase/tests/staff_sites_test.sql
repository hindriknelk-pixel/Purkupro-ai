-- Checks for 0019_staff_sites.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7','op7@p'),('00000000-0000-0000-0000-0000000000a8','lab8@p');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000a7','S');
insert into profiles (id,company_id,full_name,role,lang) values
 ('00000000-0000-0000-0000-0000000000a7','10000000-0000-0000-0000-0000000000a7','Op','worker','et'),
 ('00000000-0000-0000-0000-0000000000a8','10000000-0000-0000-0000-0000000000a7','Lab','laborer','et');
insert into sites (id,company_id,name,pending) values ('30000000-0000-0000-0000-0000000000a7','10000000-0000-0000-0000-0000000000a7','Typed site',true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', true);
set local role authenticated;
insert into sites (company_id,name,client_name,client_email) values ('10000000-0000-0000-0000-0000000000a7','New site','Client Oy','c@c.fi');
update sites set client_name = 'Aha-Best oy', client_email = 'm@a.fi', pending = false where id = '30000000-0000-0000-0000-0000000000a7';
reset role;
select pg_temp.check((select count(*) from sites where name = 'New site' and client_name = 'Client Oy') = 1, 'sites: operator adds a site with client');
select pg_temp.check((select client_name = 'Aha-Best oy' and not pending from sites where name = 'Typed site'), 'sites: operator fills in the client');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', true);
set local role authenticated;
update sites set client_name = 'X' where id = '30000000-0000-0000-0000-0000000000a7';
reset role;
select pg_temp.check((select client_name from sites where name = 'Typed site') = 'Aha-Best oy', 'sites: regular worker cannot change the client');
rollback;
