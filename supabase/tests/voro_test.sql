-- Checks for 0022_voro.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1','v@v');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000d1','V');
insert into profiles (id,company_id,full_name,role,lang) values ('00000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000d1','Võro','worker','vro');
select pg_temp.check((select lang from profiles where id='00000000-0000-0000-0000-0000000000d1') = 'vro', 'voro: profile can use Võro');
select pg_temp.check(vac_text('vro','approved') = 'Puhkus kinnitatud', 'voro: notifications fall back to Estonian');
select pg_temp.check(vac_text(null,'approved') = 'Loma hyväksytty', 'voro: no language still means Finnish');
do $$ begin
  update profiles set lang = 'xx' where id = '00000000-0000-0000-0000-0000000000d1';
  raise exception 'FAILED: voro: unknown language allowed';
exception when check_violation then raise notice 'ok: voro: unknown language still refused';
end $$;
rollback;
