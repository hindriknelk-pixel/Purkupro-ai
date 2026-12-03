-- Work cars: who drives the car now (Dec 3). Anyone who can edit cars can change it.
alter table machines add column if not exists driver_id uuid references profiles(id) on delete set null;
