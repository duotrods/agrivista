export const CONDITIONS = [
  ['healthy', 'Healthy', '#4caf50'],
  ['pest_affected', 'Pest affected', '#f59e0b'],
  ['diseased', 'Diseased', '#dc2626'],
  ['drought_stressed', 'Drought stressed', '#b45309'],
]

// Map of field id to its most recently reported condition.
export function latestConditions(reports) {
  const latest = new Map()
  for (const r of reports) {
    // A rejected report is not accepted data, so it must not drive the charts.
    if (!r.field_condition || r.status === 'rejected') continue
    const at = new Date(r.report_date ?? r.created_at).getTime()
    const seen = latest.get(r.field_id)
    if (!seen || at > seen.at) latest.set(r.field_id, { at, condition: r.field_condition })
  }
  return latest
}

// Latest reported condition per field, counted by condition.
export function conditionCounts(reports) {
  const latest = latestConditions(reports)
  return CONDITIONS.map(([value, label, color]) => ({
    label,
    color,
    value: [...latest.values()].filter((l) => l.condition === value).length,
  }))
}
