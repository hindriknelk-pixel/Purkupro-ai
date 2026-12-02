-- Roles update (2026-12-02)
-- * New role "laborer" (regular worker): hours, client sheets and chat only,
--   no machines or repairs.
-- * Operators (worker), mechanics and the office can all add machines.
-- * Developer flag: a developer can switch their own role to try every view.
--
-- The new enum value is compared as text below, because Postgres does not let
-- a new enum value be used in the same transaction that adds it.

alter type user_role add value if not exists 'laborer';

alter table profiles add column if not exists is_dev boolean not null default false;

create or replace function am_dev() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_dev from profiles where id = auth.uid() and active), false)
$$;

-- Everyone except regular workers may use machines and repairs.
create or replace function uses_machines() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role::text <> 'laborer' from profiles where id = auth.uid() and active), false)
$$;

-- People may not make themselves developers or change their own role.
drop policy "edit own profile" on profiles;
create policy "edit own profile" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and company_id = my_company() and role = my_role() and is_dev = am_dev());

-- A developer switches their own role. Nobody else can call it successfully.
create or replace function dev_set_role(new_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not am_dev() then raise exception 'not a developer'; end if;
  if new_role not in ('laborer', 'worker', 'mechanic', 'boss') then raise exception 'unknown role'; end if;
  update profiles set role = new_role::user_role where id = auth.uid();
end $$;

-- Machines: no access for regular workers; any other role may add.
drop policy "read machines" on machines;
create policy "read machines" on machines for select using (company_id = my_company() and uses_machines());
drop policy "update machines" on machines;
create policy "update machines" on machines for update using (company_id = my_company() and uses_machines())
  with check (company_id = my_company() and uses_machines());   -- operators update hour meter
drop policy "boss adds machines" on machines;
create policy "staff adds machines" on machines for insert with check (company_id = my_company() and uses_machines());

-- Repairs, machine memory and assistant: no access for regular workers.
drop policy "read issues" on issues;
create policy "read issues" on issues for select using (company_id = my_company() and uses_machines());
drop policy "report issues" on issues;
create policy "report issues" on issues for insert with check (company_id = my_company() and reported_by = auth.uid() and uses_machines());
drop policy "read notes" on machine_notes;
create policy "read notes" on machine_notes for select using (company_id = my_company() and uses_machines());
drop policy "write notes" on machine_notes;
create policy "write notes" on machine_notes for insert with check (company_id = my_company() and author_id = auth.uid() and uses_machines());
drop policy "read ai" on ai_messages;
create policy "read ai" on ai_messages for select using (company_id = my_company() and uses_machines());

grant execute on function am_dev(), uses_machines(), dev_set_role(text) to authenticated;
