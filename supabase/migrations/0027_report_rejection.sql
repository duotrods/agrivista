-- LGU staff can reject a monitoring report. A rejection needs a reason, which the farmer sees.

alter table public.field_reports add column if not exists review_note text;

-- The original status check was created inline, so find it by what it allows instead of its name.
do $$
declare
  old_check text;
begin
  for old_check in
    select conname from pg_constraint
    where conrelid = 'public.field_reports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%''submitted''%'
  loop
    execute format('alter table public.field_reports drop constraint %I', old_check);
  end loop;
end $$;

alter table public.field_reports
  add constraint field_reports_status_check check (status in ('submitted', 'reviewed', 'rejected'));

alter table public.field_reports drop constraint if exists field_reports_rejection_note;
alter table public.field_reports
  add constraint field_reports_rejection_note
  check (status <> 'rejected' or nullif(btrim(review_note), '') is not null);
