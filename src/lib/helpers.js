import { FIELD_STATUS_COLORS, FIELD_STATUS_LABELS } from './constants'

const EARTH_RADIUS_M = 6371000

/**
 * Approximates the area of a lat/lng polygon in hectares using an
 * equirectangular projection centered on the polygon's first point.
 * Accurate enough for single-field scale (a few hectares).
 */
export function calculatePolygonAreaHectares(points) {
  if (points.length < 3) return 0

  const toRad = (deg) => (deg * Math.PI) / 180
  const lat0 = toRad(points[0].lat)

  const projected = points.map((p) => ({
    x: toRad(p.lng) * Math.cos(lat0) * EARTH_RADIUS_M,
    y: toRad(p.lat) * EARTH_RADIUS_M,
  }))

  let area = 0
  for (let i = 0; i < projected.length; i++) {
    const j = (i + 1) % projected.length
    area += projected[i].x * projected[j].y - projected[j].x * projected[i].y
  }

  const squareMeters = Math.abs(area) / 2
  return Math.round((squareMeters / 10000) * 100) / 100
}

const toRad = (deg) => (deg * Math.PI) / 180
const toDeg = (rad) => (rad * 180) / Math.PI

/** Great-circle distance between two {lat,lng} points, in meters. */
export function calculateDistanceMeters(from, to) {
  const dLat = toRad(to.lat - from.lat)
  const dLng = toRad(to.lng - from.lng)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_M * c
}

/** Compass bearing from one {lat,lng} point to another, in degrees [0, 360). */
export function calculateBearing(from, to) {
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const dLng = toRad(to.lng - from.lng)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

/** Signed angular difference (-180, 180], how far to turn from `from` to reach `to` (degrees). */
export function angleDifference(from, to) {
  return ((((to - from) % 360) + 540) % 360) - 180
}

const DAYS_MS = 24 * 60 * 60 * 1000
const NEAR_HARVEST_DAYS = 14

const CAMERA_HEIGHT_M = 1.5
const VERTICAL_FOV_DEG = 65
const NEAR_PLANE_M = 0.5

/**
 * Screen [x, y] corners of a ground polygon as the camera sees it; empty when it is entirely behind.
 * `heading` is the compass direction of the camera, `pitch` its angle above (+) or below (-) level.
 */
// shortcut: assumes flat ground, a phone held upright in portrait at chest height and a ~65° vertical
// field of view; add roll and per-device calibration if outlines drift on real phones.
export function projectGroundPolygon(points, { position, heading, pitch, width, height }) {
  const h = toRad(heading)
  const p = toRad(pitch)
  const camera = points.map((point) => {
    const east = toRad(point.lng - position.lng) * Math.cos(toRad(position.lat)) * EARTH_RADIUS_M
    const north = toRad(point.lat - position.lat) * EARTH_RADIUS_M
    const ahead = north * Math.cos(h) + east * Math.sin(h)
    return {
      x: east * Math.cos(h) - north * Math.sin(h),
      y: -ahead * Math.sin(p) - CAMERA_HEIGHT_M * Math.cos(p),
      z: ahead * Math.cos(p) - CAMERA_HEIGHT_M * Math.sin(p),
    }
  })
  // Cut off whatever is behind the camera, which would otherwise project upside down.
  const inFront = camera.flatMap((a, i) => {
    const b = camera[(i + 1) % camera.length]
    const kept = a.z >= NEAR_PLANE_M ? [a] : []
    if ((a.z >= NEAR_PLANE_M) !== (b.z >= NEAR_PLANE_M)) {
      const t = (NEAR_PLANE_M - a.z) / (b.z - a.z)
      kept.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: NEAR_PLANE_M })
    }
    return kept
  })
  const focal = height / 2 / Math.tan(toRad(VERTICAL_FOV_DEG / 2))
  return inFront.map((c) => [width / 2 + (focal * c.x) / c.z, height / 2 - (focal * c.y) / c.z])
}

// White text, or dark text on light colors such as yellow and orange.
function inkFor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 135 ? '#1f2937' : '#fff'
}

/** A field's status as a badge: its label and the same color as on the map, with readable text. */
export function statusBadge(status) {
  const color = FIELD_STATUS_COLORS[status] ?? '#6B7280'
  return { label: FIELD_STATUS_LABELS[status] ?? 'No status', color, ink: inkFor(color) }
}

/** "Ready for harvest" is not a field status: it is worked out from the estimated harvest date. */
export const READY_BADGE = { label: 'Ready for harvest', color: '#7C3AED', ink: '#fff' }

/** "in 9 days", "today" or "3 days overdue" for a YYYY-MM-DD harvest date, by local calendar day. */
export function harvestCountdown(date) {
  const days = Math.round((new Date(`${date}T00:00`) - new Date().setHours(0, 0, 0, 0)) / DAYS_MS)
  if (days === 0) return 'today'
  const span = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`
  return days > 0 ? `in ${span}` : `${span} overdue`
}

/** A planted or growing field whose expected harvest is due within two weeks (or overdue). */
export function isReadyToHarvest(field) {
  if (!['planted', 'growing'].includes(field.field_status) || !field.expected_harvest) return false
  return (new Date(field.expected_harvest) - new Date()) / DAYS_MS <= NEAR_HARVEST_DAYS
}

const LOCAL_DAY_MS = 60 * 1000

/** Today as YYYY-MM-DD in the user's own time zone (toISOString would give the UTC day). */
// A date still ahead reads "to be planted", not the past tense.
export const plantedLabel = (date) => (date && date > localToday() ? 'Date to be planted' : 'Date planted')

export const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * LOCAL_DAY_MS).toISOString().slice(0, 10)

// Days from planting to harvest [earliest, latest]. PhilRice gives 104-112 for Rc216 and 106-114 for Rc222;
// shortcut: IR64, PSB Rc82 and "Other" are estimates, replace them with the LGU agriculturist's figures.
const MATURITY_DAYS = { 'NSIC Rc222': [106, 114], 'NSIC Rc216': [104, 112], IR64: [107, 116], 'PSB Rc82': [105, 112], Other: [105, 125] }

/** The harvest window for a planting date and crop variety, or null until both are known. */
export function harvestRange(plantingDate, variety) {
  const days = MATURITY_DAYS[variety]
  if (!plantingDate || !days) return null
  const [from, to] = days.map((n) => new Date(Date.parse(plantingDate) + n * DAYS_MS).toISOString().slice(0, 10))
  return { from, to }
}

export const formatRange = ({ from, to }) => {
  const format = (date) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return `${format(from)} – ${format(to)}`
}

/** A saved field's harvest: the window when its saved date came from it, otherwise the saved date. */
export function harvestText(field) {
  const range = harvestRange(field.planting_date, field.crop_variety)
  return range && range.from === field.expected_harvest ? formatRange(range) : field.expected_harvest
}

/**
 * Keeps date planted, estimated harvest and field status consistent: a crop cannot be planted, growing or
 * harvested before its planting date, and the harvest date is worked out from that date and the variety
 * (the first day of the window is what gets saved). Returns the values, plus a note when status changed.
 */
export function reconcileDates({ plantingDate, variety, status }) {
  let note = ''
  if (plantingDate && plantingDate > localToday() && ['planted', 'growing', 'harvested'].includes(status)) {
    status = 'land_prep'
    note = 'Planting date is in the future, so field status is set to Land preparation.'
  }
  return { expectedHarvest: harvestRange(plantingDate, variety)?.from ?? '', status, note }
}

/** The crop variety for display. Charts and counts use crop_variety alone, so they still group these as "Other". */
export const varietyLabel = (field) =>
  field?.crop_variety === 'Other' && field.crop_variety_other ? `Other (${field.crop_variety_other})` : field?.crop_variety

