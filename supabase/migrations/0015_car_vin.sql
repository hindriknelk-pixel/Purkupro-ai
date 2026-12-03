-- Work cars: VIN code (Dec 3). Same edit rules as other car data (0014).
alter table machines add column if not exists vin text;
