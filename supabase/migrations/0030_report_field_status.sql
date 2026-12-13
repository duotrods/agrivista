-- Monitoring reports call the crop stage "field status", the term used throughout the app.
-- Renames field_reports.crop_status to field_status. Safe to run twice.

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'field_reports' and column_name = 'crop_status'
  ) then
    alter table public.field_reports rename column crop_status to field_status;
    alter table public.field_reports rename constraint field_reports_crop_status_check to field_reports_field_status_check;
  end if;
end $$;
