-- Workers can type a new worksite in the day form.
-- Such a site is "pending" (client not known yet) until the office fills in its client.
alter table sites add column pending boolean not null default false;
alter table sites add column created_by uuid references auth.users default auth.uid();

create policy "staff adds pending site" on sites for insert with check (
  company_id = my_company() and pending and created_by = auth.uid());
