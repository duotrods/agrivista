-- Newer Supabase projects do not give API roles access to new tables automatically.
-- Signed-in users get table access; row level security still decides which rows.
-- Signed-out visitors get none: the public pages only call the public functions.

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.is_lgu_staff(), public.is_admin() to authenticated;
