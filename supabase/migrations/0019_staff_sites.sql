-- Operators and mechanics add worksites and fill in the client themselves (Dec 4):
-- the office is one person and there are many clients. Sites hold no prices.
drop policy if exists "staff adds site" on sites;
create policy "staff adds site" on sites for insert with check (company_id = my_company() and uses_machines());
drop policy if exists "staff edits site" on sites;
create policy "staff edits site" on sites for update using (company_id = my_company() and uses_machines())
  with check (company_id = my_company() and uses_machines());
