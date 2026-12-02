-- Work cars (Dec 2): kept in the machines table as kind 'car', so problem
-- reports, repairs, notes and the assistant work the same as for machines.
-- For cars the meter is kilometres (hours column) and the plate is in serial.
alter table machines drop constraint if exists machines_kind_check;
alter table machines add constraint machines_kind_check check (kind in ('excav','loader','robot','tool','car'));
alter table machines add column if not exists inspection_due date;     -- cars: next inspection (katsastus)
alter table machines add column if not exists last_service_date date;  -- when the last service was done
