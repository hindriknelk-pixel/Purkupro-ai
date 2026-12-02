-- Newer Supabase projects don't give the app's logged-in role access to new
-- tables automatically. Row level security (0001) still decides which rows
-- each person can see; these grants just let the app ask at all.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
