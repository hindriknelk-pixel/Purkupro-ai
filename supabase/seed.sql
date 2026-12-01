-- First-time setup for PurkuPro Oy. Run once in the Supabase SQL editor
-- after the migration. Then create the office user (see README) and link it.
insert into companies (name, business_id, address)
values ('PurkuPro Oy', '2362541-7', 'Sinikellonpolku 10 a, 01300 Vantaa');

insert into sites (company_id, name, client_name)
select id, 'Halli, Vantaa', null from companies where business_id = '2362541-7';

-- After you have created your own login in Authentication > Users,
-- replace the email and name below and run this to make yourself the office (boss) user:
-- insert into profiles (id, company_id, full_name, role, lang)
-- select u.id, c.id, 'Your Name', 'boss', 'fi'
-- from auth.users u, companies c
-- where u.email = 'you@example.com' and c.business_id = '2362541-7';
