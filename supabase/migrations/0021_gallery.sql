-- Gallery (Dec 6): everyone in the company shares photos from sites and machines.
-- Files go to the existing private "photos" bucket (<company_id>/<random>.jpg).
create table if not exists gallery_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade default my_company(),
  author_id uuid not null references auth.users default auth.uid(),
  photo_path text not null,
  caption text,
  site_id uuid references sites on delete set null,
  machine_id uuid references machines on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists gallery_photos_company on gallery_photos (company_id, created_at desc);
alter table gallery_photos enable row level security;
grant select, insert, update, delete on gallery_photos to authenticated;

drop policy if exists "company sees gallery" on gallery_photos;
create policy "company sees gallery" on gallery_photos for select using (company_id = my_company());
drop policy if exists "adds own photo" on gallery_photos;
create policy "adds own photo" on gallery_photos for insert with check (
  company_id = my_company() and author_id = auth.uid() and photo_path like my_company()::text || '/%');
-- The person who added it fixes the caption or tags; office and developers can too.
drop policy if exists "edits photo" on gallery_photos;
create policy "edits photo" on gallery_photos for update
  using (company_id = my_company() and (author_id = auth.uid() or is_boss() or am_dev()))
  with check (company_id = my_company());
drop policy if exists "removes photo" on gallery_photos;
create policy "removes photo" on gallery_photos for delete
  using (company_id = my_company() and (author_id = auth.uid() or is_boss() or am_dev()));

-- Removing a gallery photo also deletes its file: the uploader may delete their own
-- files, and office/developers any file in the company folder.
drop policy if exists "removes own photo file" on storage.objects;
create policy "removes own photo file" on storage.objects for delete
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = my_company()::text
         and (owner = auth.uid() or is_boss() or am_dev()));
