-- Checks for 0010_vacations.sql.
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1','w@v'),('00000000-0000-0000-0000-0000000000a2','l@v'),('00000000-0000-0000-0000-0000000000a3','boss@v'),('00000000-0000-0000-0000-0000000000a4','other@v');
insert into companies (id,name) values ('10000000-0000-0000-0000-0000000000a1','V'),('10000000-0000-0000-0000-0000000000a2','Other');
insert into profiles (id,company_id,full_name,role,lang) values
 ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000a1','Anna','worker','et'),
 ('00000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-0000000000a1','Lauri','laborer','fi'),
 ('00000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-0000000000a1','Boss','boss','fi'),
 ('00000000-0000-0000-0000-0000000000a4','10000000-0000-0000-0000-0000000000a2','Oth','boss','fi');
delete from private.push_config; delete from net.calls;
insert into private.push_config (url, secret) values ('https://x.test/api/push','sec');
insert into push_subscriptions (endpoint,user_id,company_id,p256dh,auth) values
 ('https://fcm.googleapis.com/anna','00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000a1','k','a'),
 ('https://web.push.apple.com/boss','00000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-0000000000a1','k','a'),
 ('https://web.push.apple.com/oth','00000000-0000-0000-0000-0000000000a4','10000000-0000-0000-0000-0000000000a2','k','a');
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); execute 'set local role authenticated'; end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;

-- the office's default reminders: 14 and 1 days before
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.check((select array_agg(days order by days) from vacation_reminder_days) = '{1,14}', 'default reminders 14 and 1 days before');
select pg_temp.check(coalesce((select array_agg(days order by days) from vacation_reminder_days) = '{1,14}', false), 'defaults visible to office');
delete from vacation_reminder_days where days = 1;
insert into vacation_reminder_days (days) values (3), (0);
select pg_temp.check((select array_agg(days order by days) from vacation_reminder_days) = '{0,3,14}', 'office sets its own reminder days');
reset role;

-- Anna applies
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into vacations (start_date,end_date,note) values (current_date + 3, current_date + 10, 'Summer trip');
select pg_temp.check(pg_temp.fails($q$insert into vacations (start_date,end_date,status) values (current_date, current_date, 'approved')$q$), 'worker cannot approve their own application');
select pg_temp.check(pg_temp.fails($q$insert into vacations (start_date,end_date) values (current_date + 5, current_date + 1)$q$), 'last day cannot be before the first');
select pg_temp.check(pg_temp.fails($q$insert into vacations (user_id,start_date,end_date) values ('00000000-0000-0000-0000-0000000000a2', current_date, current_date)$q$), 'cannot apply for someone else');
select pg_temp.check(pg_temp.fails($q$select vacation_decide('50000000-0000-0000-0000-0000000000a1', true)$q$), 'worker cannot decide');
select pg_temp.check(pg_temp.fails($q$update vacations set status = 'approved'$q$), 'worker cannot change status directly');
select pg_temp.check(pg_temp.fails($q$insert into vacation_reminder_days (days) values (7)$q$), 'worker cannot change reminders');
select pg_temp.check(pg_temp.fails($q$select send_vacation_reminders()$q$), 'app cannot trigger reminders');
reset role;
update vacations set id = '50000000-0000-0000-0000-0000000000a1' where note = 'Summer trip';
select pg_temp.check((select count(*) from net.calls) = 1 and (select body->>'title' from net.calls) = 'Uusi lomahakemus', 'office notified of the new application');
select pg_temp.check((select body->'subs'->0->>'endpoint' from net.calls) like '%/boss' and (select jsonb_array_length(body->'subs') from net.calls) = 1, 'only this company''s office notified');
delete from net.calls;

-- another regular worker sees only their own; other company sees nothing
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check((select count(*) from vacations) = 0, 'colleague does not see Anna''s application');
insert into vacations (start_date,end_date) values (current_date + 30, current_date + 31);
select pg_temp.check((select count(*) from vacations) = 1, 'regular worker can apply');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a4');
select pg_temp.check((select count(*) from vacations) = 0, 'other company sees nothing');
select pg_temp.check(pg_temp.fails($q$select vacation_decide('50000000-0000-0000-0000-0000000000a1', true)$q$), 'other company office cannot decide');
reset role;
delete from net.calls;

-- office approves; Anna gets it in Estonian
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.check((select count(*) from vacations) = 2, 'office sees all applications');
select vacation_decide('50000000-0000-0000-0000-0000000000a1', true, 'Have fun');
reset role;
select pg_temp.check((select status from vacations where id = '50000000-0000-0000-0000-0000000000a1') = 'approved', 'approved');
select pg_temp.check((select body->>'title' from net.calls) = 'Puhkus kinnitatud' and (select body->'subs'->0->>'endpoint' from net.calls) like '%/anna', 'worker notified in own language');
select pg_temp.check((select body->>'body' from net.calls) like '% · Have fun', 'office note included');
delete from net.calls;

-- reminders: vacation starts in 3 days and the office chose 3
select pg_temp.check(send_vacation_reminders() = 1, 'reminder sent 3 days before');
select pg_temp.check((select body->>'title' from net.calls) = 'Loma alkaa 3 päivän päästä' and (select body->>'body' from net.calls) like 'Anna: %', 'reminder text');
select pg_temp.check(send_vacation_reminders() = 0, 'same reminder not sent twice');
update vacations set start_date = current_date + 14, end_date = current_date + 20 where id = '50000000-0000-0000-0000-0000000000a1';
select pg_temp.check(send_vacation_reminders() = 1, '14-day reminder');
update vacations set status = 'pending' where id = '50000000-0000-0000-0000-0000000000a1';
delete from vacation_reminders_sent;
select pg_temp.check(send_vacation_reminders() = 0, 'no reminders for unapproved vacations');
update vacations set status = 'approved' where id = '50000000-0000-0000-0000-0000000000a1';
delete from net.calls;

-- Anna cancels the approved vacation; office hears about it
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select vacation_cancel('50000000-0000-0000-0000-0000000000a1');
select pg_temp.check(pg_temp.fails($q$select vacation_cancel('50000000-0000-0000-0000-0000000000a1')$q$), 'cannot cancel twice');
reset role;
select pg_temp.check((select body->>'title' from net.calls) = 'Loma peruttu', 'office notified of the cancellation');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.check(pg_temp.fails($q$select vacation_decide('50000000-0000-0000-0000-0000000000a1', true)$q$), 'cancelled cannot be approved');
reset role;
rollback;
