-- Removing a machine or car (Dec 4): it is hidden (active = false), so its repair
-- history, hours and storage records stay. Only the office, mechanics and developers
-- may remove or bring one back.
create or replace function guard_machine_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.active is distinct from old.active and auth.uid() is not null
     and not (is_boss() or my_role() = 'mechanic' or am_dev()) then
    raise exception 'only the office, mechanics and developers can remove machines';
  end if;
  return new;
end $$;
drop trigger if exists guard_machine_active on machines;
create trigger guard_machine_active before update on machines for each row execute function guard_machine_active();
