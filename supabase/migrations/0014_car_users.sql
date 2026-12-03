-- Work cars (Dec 3): several users per car, and who may change a car.
-- A car can be changed only by the person who added it, the office (boss),
-- mechanics, or the car's own users. Machines keep the old rule.

-- In case "Copy car user" (0013) was not run yet.
alter table machines add column if not exists driver_id uuid references profiles(id) on delete set null;
-- Who added it. Older cars have no adder; the office, mechanics and their users can change them.
alter table machines add column if not exists created_by uuid default auth.uid() references profiles(id) on delete set null;

create table if not exists car_users (
  machine_id uuid not null references machines(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  primary key (machine_id, user_id)
);
alter table car_users enable row level security;
grant select, insert, delete on car_users to authenticated;

-- The single driver becomes the first user.
insert into car_users (machine_id, user_id, company_id)
select id, driver_id, company_id from machines where driver_id is not null
on conflict do nothing;

create or replace function can_edit_car(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from machines m
    where m.id = mid and m.company_id = my_company() and uses_machines()
      and (m.kind <> 'car'
        or my_role() in ('boss', 'mechanic')
        or m.created_by = auth.uid()
        or exists (select 1 from car_users c where c.machine_id = m.id and c.user_id = auth.uid()))
  )
$$;
grant execute on function can_edit_car(uuid) to authenticated;

drop policy if exists "update machines" on machines;
create policy "update machines" on machines for update
  using (company_id = my_company() and uses_machines() and can_edit_car(id))
  with check (company_id = my_company() and uses_machines());

drop policy if exists "staff adds machines" on machines;
create policy "staff adds machines" on machines for insert
  with check (company_id = my_company() and uses_machines() and (created_by is null or created_by = auth.uid()));

drop policy if exists "read car users" on car_users;
create policy "read car users" on car_users for select using (company_id = my_company() and uses_machines());
drop policy if exists "edit car users" on car_users;
create policy "edit car users" on car_users for insert with check (company_id = my_company() and can_edit_car(machine_id));
drop policy if exists "remove car users" on car_users;
create policy "remove car users" on car_users for delete using (company_id = my_company() and can_edit_car(machine_id));
