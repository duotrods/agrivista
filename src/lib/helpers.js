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

/** AR overlay categories from the capstone proposal, plus harvested and unknown. */
export const AR_CATEGORIES = {
  land_condition: { label: 'Land Condition', color: '#6B7280' },
  newly_planted: { label: 'Newly Planted', color: '#65A30D' },
  growth_status: { label: 'Growth Status', color: '#16A34A' },
  ready_for_harvest: { label: 'Ready for Harvest', color: '#D97706' },
  harvested: { label: 'Harvested', color: '#1B5E20' },
  unknown: { label: 'Unspecified', color: '#9CA3AF' },
}

const CATEGORY_BY_STATUS = { fallow: 'land_condition', land_prep: 'land_condition', planted: 'newly_planted', growing: 'growth_status', harvested: 'harvested' }

export function getFieldARCategory(field) {
  const key = isReadyToHarvest(field) ? 'ready_for_harvest' : CATEGORY_BY_STATUS[field.field_status] ?? 'unknown'
  return { key, ...AR_CATEGORIES[key] }
}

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
