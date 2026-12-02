-- Workshop storage (Dec 2): fluids, grease and other supplies.
-- Anyone who uses machines marks what they take; mechanics and the office
-- restock, count and set the "order more" level. Every change is logged.
-- Amounts change only through the functions below, so two people taking at
-- the same time can't overwrite each other.

create or replace function stock_keeper() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role::text in ('mechanic', 'boss') from profiles where id = auth.uid() and active), false)
$$;

create table stock_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade default my_company(),
  name text not null check (length(trim(name)) > 0),
  unit text not null default 'pcs' check (unit in ('l', 'can', 'tube', 'pcs', 'kg', 'bucket')),
  qty numeric,                          -- null = not counted yet
  min_qty numeric not null default 0,   -- at or below this: order more
  sort int not null default 100,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on stock_items (company_id, sort);

create table stock_moves (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  item_id uuid not null references stock_items on delete cascade,
  user_id uuid not null references auth.users,
  kind text not null check (kind in ('take', 'add', 'count')),
  amount numeric not null,              -- take/add: how much; count: the new total
  qty_after numeric,
  machine_id uuid references machines on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index on stock_moves (company_id, created_at desc);
create index on stock_moves (item_id, created_at desc);

alter table stock_items enable row level security;
alter table stock_moves enable row level security;

revoke all on stock_items, stock_moves from authenticated;
grant select on stock_items, stock_moves to authenticated;
grant insert (company_id, name, unit, qty, min_qty, sort) on stock_items to authenticated;
grant update (name, unit, min_qty, sort, active) on stock_items to authenticated;

create policy "read stock" on stock_items for select using (company_id = my_company() and uses_machines());
create policy "keeper adds stock item" on stock_items for insert with check (company_id = my_company() and stock_keeper());
create policy "keeper edits stock item" on stock_items for update using (company_id = my_company() and stock_keeper())
  with check (company_id = my_company() and stock_keeper());
create policy "read stock moves" on stock_moves for select using (company_id = my_company() and uses_machines());

-- kind: 'take' (anyone who uses machines), 'add' or 'count' (mechanic/office).
create or replace function stock_move(item uuid, kind text, amount numeric, machine uuid default null, note text default null)
returns numeric
language plpgsql security definer set search_path = public as $$
declare it stock_items; after numeric;
begin
  select * into it from stock_items where id = item and company_id = my_company() and active for update;
  if not found or not uses_machines() then raise exception 'no access'; end if;
  if kind not in ('take', 'add', 'count') then raise exception 'unknown kind'; end if;
  if kind in ('add', 'count') and not stock_keeper() then raise exception 'only mechanic or office'; end if;
  if amount is null or amount < 0 or (kind <> 'count' and amount = 0) then raise exception 'bad amount'; end if;
  if machine is not null and not exists (select 1 from machines where id = machine and company_id = it.company_id) then
    raise exception 'unknown machine';
  end if;
  after := case kind when 'take' then coalesce(it.qty, 0) - amount
                     when 'add' then coalesce(it.qty, 0) + amount
                     else amount end;
  update stock_items set qty = after, updated_at = now() where id = item;
  insert into stock_moves (company_id, item_id, user_id, kind, amount, qty_after, machine_id, note)
  values (it.company_id, item, auth.uid(), kind, amount, after, machine, nullif(trim(note), ''));
  return after;
end $$;

revoke execute on function stock_move(uuid, text, numeric, uuid, text) from public;
grant execute on function stock_keeper(), stock_move(uuid, text, numeric, uuid, text) to authenticated;

-- Starting list for every company that has no storage items yet.
insert into stock_items (company_id, name, unit, sort)
select c.id, v.name, v.unit, v.sort
from companies c
cross join (values ('Hydraulic fluid 46', 'l', 10), ('Hitachi hydraulic fluid', 'l', 20),
                   ('Brake cleaner', 'l', 30), ('Brake cleaner', 'can', 31),
                   ('Blue grease', 'tube', 40), ('Breaker grease', 'tube', 50)) as v(name, unit, sort)
where not exists (select 1 from stock_items s where s.company_id = c.id);
