-- When a farmer picks "Other" as the crop variety, the variety they typed is kept here.
-- crop_variety itself stays "Other", so charts and counts keep grouping those fields together.

alter table public.rice_fields
  add column if not exists crop_variety_other text;

alter table public.rice_fields
  drop constraint if exists rice_fields_crop_variety_other_length;
alter table public.rice_fields
  add constraint rice_fields_crop_variety_other_length
  check (crop_variety_other is null or char_length(crop_variety_other) <= 100);
