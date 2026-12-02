-- In-app bug reports: anyone can send one; the developer (and office) sees them all.
create table bug_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade default my_company(),
  user_id uuid not null references auth.users default auth.uid(),
  page text,
  text text not null check (length(trim(text)) > 0),
  photo_path text,
  device text,
  app_role text,
  status text not null default 'open' check (status in ('open','fixed','wontfix')),
  note text,
  created_at timestamptz not null default now()
);
create index on bug_reports (company_id, created_at desc);
alter table bug_reports enable row level security;
grant select, insert, update on bug_reports to authenticated;

create policy "send bug report" on bug_reports for insert
  with check (company_id = my_company() and user_id = auth.uid());
create policy "see bug reports" on bug_reports for select
  using (company_id = my_company() and (user_id = auth.uid() or am_dev() or is_boss()));
create policy "developer updates bug reports" on bug_reports for update
  using (company_id = my_company() and am_dev()) with check (company_id = my_company() and am_dev());
