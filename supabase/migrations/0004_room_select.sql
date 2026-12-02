-- Starting a site chat failed with "new row violates row-level security
-- policy". The app inserts the room and reads it back in one statement; the
-- read-back check used can_see_room(), which looks the room up in a snapshot
-- taken before the insert, so it could not see the new room. The check now
-- uses the row's own columns.
drop policy "see rooms" on chat_rooms;
create policy "see rooms" on chat_rooms for select using (
  company_id = my_company()
  and (kind = 'company' or is_boss()
       or exists (select 1 from chat_members m where m.room_id = id and m.user_id = auth.uid()))
);
