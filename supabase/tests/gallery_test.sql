-- Checks for 0021_gallery.sql.
begin;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1','b@g'),('00000000-0000-0000-0000-0000000000c2','w@g'),('00000000-0000-0000-0000-0000000000c3','l@g'),('00000000-0000-0000-0000-0000000000c4','x@g');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000c1','G'),('10000000-0000-0000-0000-0000000000c2','Other');
insert into profiles (id,company_id,full_name,role,lang) values
 ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','Boss','boss','et'),
 ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','Op','worker','et'),
 ('00000000-0000-0000-0000-0000000000c3','10000000-0000-0000-0000-0000000000c1','Lab','laborer','et'),
 ('00000000-0000-0000-0000-0000000000c4','10000000-0000-0000-0000-0000000000c2','Out','worker','et');
-- operator adds two photos
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
set local role authenticated;
insert into gallery_photos (id, photo_path, caption) values ('20000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1/a.jpg','Site A');
insert into gallery_photos (id, photo_path) values ('20000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1/b.jpg');
reset role;
select pg_temp.check((select count(*) from gallery_photos where author_id='00000000-0000-0000-0000-0000000000c2') = 2, 'gallery: operator adds photos');
-- regular worker sees them, cannot change or delete
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
set local role authenticated;
select pg_temp.check((select count(*) from gallery_photos) = 2, 'gallery: regular worker sees company photos');
update gallery_photos set caption = 'X' where id = '20000000-0000-0000-0000-0000000000c1';
delete from gallery_photos where id = '20000000-0000-0000-0000-0000000000c1';
reset role;
select pg_temp.check((select caption from gallery_photos where id='20000000-0000-0000-0000-0000000000c1') = 'Site A', 'gallery: others cannot edit or remove a photo');
-- other company sees nothing and cannot point at our folder
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c4', true);
set local role authenticated;
select pg_temp.check((select count(*) from gallery_photos) = 0, 'gallery: other company sees nothing');
do $$ begin
  insert into gallery_photos (photo_path) values ('10000000-0000-0000-0000-0000000000c1/z.jpg');
  raise exception 'FAILED: gallery: foreign folder insert allowed';
exception when insufficient_privilege then raise notice 'ok: gallery: cannot add a photo from another company folder';
end $$;
reset role;
-- author removes own, boss removes any
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
set local role authenticated;
delete from gallery_photos where id = '20000000-0000-0000-0000-0000000000c2';
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
set local role authenticated;
delete from gallery_photos where id = '20000000-0000-0000-0000-0000000000c1';
reset role;
select pg_temp.check((select count(*) from gallery_photos) = 0, 'gallery: author and office remove photos');
rollback;
