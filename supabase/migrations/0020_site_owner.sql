-- Operators and mechanics edit only the sites they added themselves, or a site still
-- missing its client (typed in the day form). Sites the office set up stay office-only.
-- Office (boss) keeps full rights via "boss edits sites"; developers keep full edit.
drop policy if exists "staff adds site" on sites;
create policy "staff adds site" on sites for insert with check (
  company_id = my_company() and uses_machines() and created_by = auth.uid());
drop policy if exists "staff edits site" on sites;
create policy "staff edits site" on sites for update
  using (company_id = my_company() and uses_machines() and (created_by = auth.uid() or pending or am_dev()))
  with check (company_id = my_company() and uses_machines());
