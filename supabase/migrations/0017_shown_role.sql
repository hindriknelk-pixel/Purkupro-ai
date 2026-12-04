-- The role other people see. Developers switch their real role to test the app
-- ("try the app as"), so colleagues see shown_role instead and the switch stays private.
alter table profiles add column if not exists shown_role user_role;

-- Everyone shows their current role, except developers, who show as operators
-- until the office or they themselves pick another one.
update profiles set shown_role = case when is_dev then 'worker'::user_role else role end
where shown_role is null;

-- Only the office or a developer (for themselves) may change what is shown.
create or replace function guard_shown_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.shown_role is distinct from old.shown_role and auth.uid() is not null
     and not is_boss() and not am_dev() then
    new.shown_role := old.shown_role;
  end if;
  return new;
end $$;
drop trigger if exists guard_shown_role on profiles;
create trigger guard_shown_role before update on profiles for each row execute function guard_shown_role();
