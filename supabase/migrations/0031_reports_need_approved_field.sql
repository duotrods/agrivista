-- A farmer can send a monitoring report only for a field that LGU staff have approved.
-- (A report that moves the field to a new stage sends it back for review afterwards, so the
-- next report waits for approval again.)

drop policy if exists "Farmers can submit reports for own fields" on field_reports;
create policy "Farmers can submit reports for own fields" on field_reports
  for insert with check (
    submitted_by = auth.uid()
    and exists (
      select 1 from rice_fields
      where rice_fields.id = field_reports.field_id
      and rice_fields.farmer_id = auth.uid()
      and rice_fields.is_verified = true
    )
  );
