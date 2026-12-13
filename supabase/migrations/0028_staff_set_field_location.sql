-- Farmers register a field without a map pin; LGU staff set the pin and boundary.
-- A field may therefore exist without coordinates, but it cannot be approved
-- (and so cannot reach Community or the public map) until staff have pinned it.

alter table public.rice_fields
  alter column latitude drop not null,
  alter column longitude drop not null;

alter table public.rice_fields
  drop constraint if exists rice_fields_approved_needs_location;
alter table public.rice_fields
  add constraint rice_fields_approved_needs_location
  check (not is_verified or (latitude is not null and longitude is not null));
