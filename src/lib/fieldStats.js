import { FIELD_STATUS_LABELS, SEED_TYPES } from './constants'
import { MONTHS } from './period'
import { varietyLabel } from './helpers'

const NONE = 'Not specified'
const cap = (value) => value.charAt(0).toUpperCase() + value.slice(1)
const hectares = (fields) => fields.reduce((sum, f) => sum + Number(f.area_hectares ?? 0), 0)

/** Groups fields by a label: [{ name, value: fields, hectares }], biggest group first ("Not specified" last). */
function group(fields, labelOf) {
  const groups = new Map()
  for (const field of fields) {
    const name = labelOf(field) ?? NONE
    groups.set(name, [...(groups.get(name) ?? []), field])
  }
  return [...groups.entries()]
    .map(([name, items]) => ({ name, value: items.length, hectares: hectares(items) }))
    .sort((a, b) => (a.name === NONE) - (b.name === NONE) || b.value - a.value || a.name.localeCompare(b.name))
}

export const bySeedType = (fields) => group(fields, (f) => SEED_TYPES.find((t) => t.value === f.seed_type)?.label)
// crop_variety stays "Other" when a farmer types their own, so those fields are grouped together here.
export const byVariety = (fields) => group(fields, (f) => f.crop_variety)
export const byIrrigation = (fields) => group(fields, (f) => f.irrigation_type && cap(f.irrigation_type))
export const bySoil = (fields) => group(fields, (f) => f.soil_type && cap(f.soil_type))
export const byPurok = (fields) => group(fields, (f) => f.purok ?? 'Unspecified').sort((a, b) => a.name.localeCompare(b.name))

/** Upcoming harvests by month, earliest first: [{ name: 'Jan 2027', value: fields, hectares }]. */
export function harvestByMonth(fields, today = new Date().toISOString().slice(0, 10)) {
  const months = new Map()
  for (const f of fields) {
    if (!f.expected_harvest || f.expected_harvest < today) continue
    const key = f.expected_harvest.slice(0, 7)
    months.set(key, [...(months.get(key) ?? []), f])
  }
  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => ({
    name: `${MONTHS[Number(key.slice(5)) - 1].slice(0, 3)} ${key.slice(0, 4)}`,
    value: items.length,
    hectares: hectares(items),
  }))
}

const table = (title, head, data) => ({ title, head: [head, 'Fields', 'Hectares'], rows: data.map((d) => [d.name, d.value, d.hectares.toFixed(2)]) })

/** Breakdown tables for the exports. */
export const breakdownSections = (fields) => [
  table('Seed type (Hybrid / Inbred)', 'Seed type', bySeedType(fields)),
  table('Crop variety', 'Variety', byVariety(fields)),
  table('Irrigation type', 'Irrigation', byIrrigation(fields)),
  table('Soil type', 'Soil', bySoil(fields)),
]
export const harvestSection = (fields) => table('Harvest projections', 'Estimated harvest', harvestByMonth(fields))

const REVIEW = { pending: 'Pending', needs_correction: 'Needs correction', rejected: 'Rejected' }

/**
 * A list of every field in the style of the paper registry: owner, area, and a tick under Hybrid or Inbred,
 * plus the other field details. The PDF draws it on landscape pages with running sub-totals.
 */
export function registrySection(fields, title) {
  const sorted = [...fields].sort((a, b) => (a.purok ?? '').localeCompare(b.purok ?? '') || (a.owner_name ?? '').localeCompare(b.owner_name ?? ''))
  return {
    title,
    registry: { areaColumn: 4, checkColumns: [5, 6] },
    head: ['No.', 'Owner name', 'Maintainer', 'Purok', 'Area (ha)', 'Hybrid', 'Inbred', 'Field status', 'Crop variety', 'Planting date', 'Est. harvest', 'Review'],
    rows: sorted.map((f, i) => [
      i + 1,
      f.owner_name ?? '',
      f.maintainer_name ?? '',
      f.purok ?? '',
      Number(f.area_hectares ?? 0).toFixed(2),
      f.seed_type === 'hybrid' ? 'Yes' : '',
      f.seed_type === 'inbred' ? 'Yes' : '',
      FIELD_STATUS_LABELS[f.field_status] ?? '',
      varietyLabel(f) ?? '',
      f.planting_date ?? '',
      f.expected_harvest ?? '',
      f.is_verified ? 'Approved' : REVIEW[f.review_status] ?? 'Pending',
    ]),
  }
}
