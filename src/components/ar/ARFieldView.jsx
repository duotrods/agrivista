import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  READY_BADGE,
  angleDifference,
  calculateBearing,
  calculateDistanceMeters,
  calculatePolygonAreaHectares,
  harvestCountdown,
  isReadyToHarvest,
  plantedLabel,
  projectGroundPolygon,
  statusBadge,
  varietyLabel,
} from '../../lib/helpers'
import { CONDITIONS, latestConditions } from '../../lib/fieldConditions'
import { useDeviceHeading } from '../../hooks/useDeviceHeading'
import { listReportConditions } from '../../services/reportService'

const HALF_FOV_DEG = 35
const MAX_DISTANCE_M = 3000
// Closer than this you are standing on the field, where a compass bearing to its pin means nothing.
const ON_SITE_M = 30
// Farther than this a boundary is only a sliver on the horizon, so a marker reads better.
const OUTLINE_MAX_M = 300

// A field status (or Ready for harvest) as a colored label.
function Badge({ badge, large = false }) {
  return (
    <span className={`rounded font-medium ${large ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[0.625rem]'}`} style={{ backgroundColor: badge.color, color: badge.ink }}>
      {badge.label}
    </span>
  )
}

function formatDistance(meters) {
  if (meters <= ON_SITE_M) return 'You are here'
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${Math.round(meters)} m`
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function useWindowSize() {
  const read = () => ({ width: window.innerWidth, height: window.innerHeight })
  const [size, setSize] = useState(read)
  useEffect(() => {
    const onResize = () => setSize(read())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

export function ARFieldView({ fields, linkBase = '/fields', onClose }) {
  const videoRef = useRef(null)
  const navigate = useNavigate()
  const { heading, pitch, error: headingError, needsPermission, requestPermission } = useDeviceHeading()
  const { width, height } = useWindowSize()
  const [showDetails, setShowDetails] = useState(false)

  const [position, setPosition] = useState(null)
  const [cameraError, setCameraError] = useState(null)
  const [geoError, setGeoError] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  // null while loading, false if the reports could not be read.
  const [conditions, setConditions] = useState(null)

  useEffect(() => {
    listReportConditions()
      .then((reports) => setConditions(latestConditions(reports)))
      .catch(() => setConditions(false))
  }, [])

  useEffect(() => {
    let stream
    let closed = false
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s
        // Permission can be granted after the view was closed; do not leave the camera on.
        if (closed) stop()
        else if (videoRef.current) videoRef.current.srcObject = s
      })
      .catch((err) => setCameraError(err.message))

    return () => {
      closed = true
      stop()
    }
  }, [])

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser.')
      return
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => setGeoError(err.message),
      { enableHighAccuracy: true },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  const inRange = position
    ? fields
        .filter((field) => field.latitude != null && field.longitude != null && field.review_status !== 'rejected')
        .map((field) => {
          const target = { lat: field.latitude, lng: field.longitude }
          const distance = calculateDistanceMeters(position, target)
          let diff = null
          if (distance <= ON_SITE_M) diff = 0
          else if (heading !== null) diff = angleDifference(heading, calculateBearing(position, target))
          return { field, distance, diff, badge: statusBadge(field.field_status), ready: isReadyToHarvest(field) }
        })
        .filter((f) => f.distance <= MAX_DISTANCE_M)
        .sort((a, b) => a.distance - b.distance)
    : []

  // Fields with a drawn boundary are outlined on the ground instead of getting a marker.
  const outlines = []
  if (position && heading !== null && pitch !== null) {
    const view = { position, heading, pitch, width, height }
    for (const item of inRange) {
      const boundary = item.field.polygon_coords
      if (!Array.isArray(boundary) || boundary.length < 3 || item.distance > OUTLINE_MAX_M) continue
      const corners = projectGroundPolygon(boundary, view)
      const xs = corners.map(([x]) => x)
      const ys = corners.map(([, y]) => y)
      const onScreen = corners.length > 2 && Math.max(...xs) > 0 && Math.min(...xs) < width && Math.max(...ys) > 0 && Math.min(...ys) < height
      const centre = {
        lat: boundary.reduce((sum, p) => sum + p.lat, 0) / boundary.length,
        lng: boundary.reduce((sum, p) => sum + p.lng, 0) / boundary.length,
      }
      const [anchor] = projectGroundPolygon([centre], view)
      outlines.push({
        ...item,
        corners,
        onScreen,
        anchor: anchor && anchor[0] >= 0 && anchor[0] <= width ? anchor : null,
        hectares: item.field.area_hectares ?? calculatePolygonAreaHectares(boundary),
      })
    }
  }
  const outlined = new Set(outlines.map((o) => o.field.id))
  const markers = inRange.filter((f) => !outlined.has(f.field.id) && f.diff !== null && Math.abs(f.diff) <= HALF_FOV_DEG)
  // Markers move below the outline's area label so they never cover it.
  const markerTop = outlines.some((o) => o.onScreen && o.anchor) ? 52 : 28
  const visible = inRange.filter((f) => markers.includes(f) || outlines.some((o) => o.field.id === f.field.id && o.onScreen))
  // A tapped field stays open; otherwise the card follows the nearest field in view.
  const selected = inRange.find((f) => f.field.id === selectedId) ?? visible[0]

  function conditionOf(fieldId) {
    if (conditions === null) return 'Loading...'
    if (conditions === false) return 'Unavailable'
    const value = conditions.get(fieldId)?.condition
    return CONDITIONS.find(([key]) => key === value)?.[1] ?? 'Not reported'
  }

  let hint = null
  if (!position) hint = geoError ? null : 'Getting your location...'
  else if (inRange.length === 0) hint = 'No fields within 3 km of you.'
  else if (visible.length === 0) {
    if (heading !== null) hint = 'No fields in this direction. Turn around.'
    else if (!headingError) hint = 'Waiting for the compass. Move your phone in a figure eight.'
  }

  return (
    <div className="ar-view fixed inset-0 z-[2000] bg-black" role="dialog" aria-modal="true" aria-label="Augmented reality field view">
      <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />

      {needsPermission && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
          <button type="button" onClick={requestPermission} className="rounded bg-green-700 px-4 py-3 text-white">
            Enable Compass
          </button>
        </div>
      )}

      <div className="absolute inset-x-3 top-3 z-30 flex flex-col items-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full bg-black/60 px-4 py-2 text-white">
          ✕ Close
        </button>
        {selected && !needsPermission && (
          <ul className="flex flex-wrap justify-end gap-1.5" aria-label="Selected field">
            {[
              { dot: selected.badge.color, text: `Field status: ${selected.badge.label}` },
              { text: `Field condition: ${conditionOf(selected.field.id)}` },
              selected.field.planting_date && { text: `${plantedLabel(selected.field.planting_date)}: ${selected.field.planting_date}` },
              selected.field.expected_harvest && (selected.ready
                ? { dot: READY_BADGE.color, text: `Ready for harvest: est. ${selected.field.expected_harvest} (${harvestCountdown(selected.field.expected_harvest)})` }
                : { text: `Estimated harvest: ${selected.field.expected_harvest}` }),
            ].filter(Boolean).map(({ dot, text }) => (
              <li key={text} className="flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">
                {dot && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} />}
                {text}
              </li>
            ))}
          </ul>
        )}
        {(cameraError || geoError || headingError) && (
          <div role="alert" className="self-stretch rounded bg-red-600/90 p-3 text-sm text-white">
            {cameraError && <p>Camera: {cameraError}</p>}
            {geoError && <p>Location: {geoError}</p>}
            {headingError && <p>Compass: {headingError}</p>}
          </div>
        )}
      </div>

      {hint && !needsPermission && (
        <p className="absolute inset-x-6 top-1/2 text-center text-sm text-white/90 drop-shadow">{hint}</p>
      )}

      {outlines.length > 0 && !needsPermission && (
        <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
          {outlines.filter((o) => o.onScreen).map(({ field, corners, badge }) => (
            <polygon key={field.id} data-field={field.id} points={corners.map((c) => c.join(',')).join(' ')} fill={badge.color} fillOpacity="0.25" stroke={badge.color} strokeWidth="4" strokeLinejoin="round" />
          ))}
        </svg>
      )}
      {!needsPermission && outlines.filter((o) => o.onScreen && o.anchor).map(({ field, anchor, hectares }) => {
        const x = clamp(anchor[0], 90, width - 90)
        const tip = clamp(anchor[1], 230, height - 160)
        const labelBottom = tip - 60
        return (
          <div key={field.id} style={{ zIndex: selected?.field.id === field.id ? 12 : 11 }} className="pointer-events-none absolute inset-0">
            <svg className="absolute inset-0" width={width} height={height} aria-hidden="true">
              <path d={`M${x} ${labelBottom} L${anchor[0]} ${tip - 4}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              <path d={`M${anchor[0] - 10} ${tip - 14} L${anchor[0]} ${tip} L${anchor[0] + 10} ${tip - 14} Z`} fill="#fff" />
            </svg>
            <button
              type="button"
              onClick={() => setSelectedId(field.id)}
              aria-pressed={selected?.field.id === field.id}
              className="pointer-events-auto absolute flex max-w-[170px] -translate-x-1/2 -translate-y-full flex-col items-center rounded-xl bg-white px-4 py-2 text-gray-900 shadow-lg"
              style={{ left: x, top: labelBottom }}
            >
              <span className="whitespace-nowrap text-lg font-bold">{hectares} hectares</span>
              <span className="max-w-full truncate text-xs text-gray-600">{field.field_name}</span>
            </button>
          </div>
        )
      })}

      {markers.map(({ field, distance, diff, badge, ready }, i) => (
        <button
          key={field.id}
          type="button"
          onClick={() => setSelectedId(field.id)}
          aria-pressed={selected?.field.id === field.id}
          className="absolute flex max-w-[45%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-lg border-2 bg-black/70 px-3 py-2 text-white"
          // Nearby markers are staggered so fields in the same direction do not hide each other.
          style={{ left: `${clamp(50 + (diff / HALF_FOV_DEG) * 50, 22, 78)}%`, top: `${markerTop + (i % 3) * 11}%`, zIndex: selected?.field.id === field.id ? 10 : 1, borderColor: badge.color }}
        >
          <span className="max-w-full truncate text-sm font-medium">{field.field_name}</span>
          <Badge badge={badge} />
          {ready && <Badge badge={READY_BADGE} />}
          {ready && <span className="text-xs text-white/80">Est. {field.expected_harvest} ({harvestCountdown(field.expected_harvest)})</span>}
          <span className="text-xs text-white/80">{formatDistance(distance)}</span>
        </button>
      ))}

      {selected && !needsPermission && (
        <section aria-label="Field information" className="absolute inset-x-3 bottom-3 z-[15] mx-auto max-h-[55%] max-w-md overflow-y-auto rounded-xl bg-black/80 p-4 text-white backdrop-blur-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">{selected.field.field_name}</h2>
              <p className="text-xs text-white/70">{[formatDistance(selected.distance), selected.field.purok].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge badge={selected.badge} large />
              {selected.ready && <Badge badge={READY_BADGE} large />}
            </div>
          </div>
          <p className="mt-2 text-xs">Field condition: {conditionOf(selected.field.id)}</p>
          {showDetails && (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  ['Field status', <Badge key="status" badge={selected.badge} />],
                  ['Field condition', conditionOf(selected.field.id)],
                  [plantedLabel(selected.field.planting_date), selected.field.planting_date],
                  ['Estimated harvest', selected.field.expected_harvest && [
                    selected.field.expected_harvest,
                    ['planted', 'growing'].includes(selected.field.field_status) && `(${harvestCountdown(selected.field.expected_harvest)})`,
                  ].filter(Boolean).join(' ')],
                  ['Soil type', selected.field.soil_type],
                  ['Irrigation', selected.field.irrigation_type],
                  ['Area', selected.field.area_hectares != null && `${selected.field.area_hectares} ha`],
                  ['Crop variety', varietyLabel(selected.field)],
                ].map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-white/60">{name}</dt>
                    <dd className="font-medium">{value || 'Not provided'}</dd>
                  </div>
                ))}
              </dl>
              {!(selected.field.polygon_coords?.length >= 3) && (
                <p className="mt-2 text-xs text-white/70">No boundary drawn yet, so this field shows as a marker instead of an outline.</p>
              )}
            </>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setShowDetails((shown) => !shown)} aria-expanded={showDetails} className="flex-1 rounded-lg border border-white/40 px-3 py-2 text-sm font-medium">
              {showDetails ? 'Hide details' : 'Show details'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate(`${linkBase}/${selected.field.id}`)
              }}
              className="flex-1 rounded-lg bg-green-700 px-3 py-2 text-sm font-medium"
            >
              Open field
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
