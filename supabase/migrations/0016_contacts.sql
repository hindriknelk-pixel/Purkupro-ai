-- Contact info on the People page: everyone sees colleagues' phone and email.
-- People edit their own (existing "edit own profile" policy); the office edits anyone's.
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists email text;

-- Fill from the login: phone logins are <digits>@tel.purkupro.fi, others are real emails.
update profiles p set
  phone = case when u.email like '%@tel.purkupro.fi' then '+' || split_part(u.email, '@', 1) end,
  email = case when u.email not like '%@tel.purkupro.fi' then u.email end
from auth.users u
where u.id = p.id and p.phone is null and p.email is null;
