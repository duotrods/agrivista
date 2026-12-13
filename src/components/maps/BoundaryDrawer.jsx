import { useState } from 'react'
import { calculatePolygonAreaHectares } from '../../lib/helpers'
import { updateFieldBoundary } from '../../services/fieldService'
import { MapView } from './MapView'

// "lat, lng" per line, as copied from Google Maps. Returns the points or an error naming the bad line.
function parseCoordinates(text) {
  const points = []
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  for (const [i, line] of lines.entries()) {
    const [lat, lng, ...extra] = line.split(/[\s,;]+/).map(Number)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || extra.length > 0 || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return { error: `Line ${i + 1} is not a valid "latitude, longitude" pair.` }
    }
    points.push({ lat, lng })
  }
  return points.length > 0 ? { points } : { error: 'Enter at least one latitude, longitude pair.' }
}

export function BoundaryDrawer({ fieldId, initialPoints = [], onSaved }) {
  const [points, setPoints] = useState(initialPoints)
  const [capturing, setCapturing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [coordText, setCoordText] = useState('')
  const [error, setError] = useState(null)

  function addPoint() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.')
      return
    }
    setCapturing(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPoints((prev) => [...prev, { lat: pos.coords.latitude, lng: pos.coords.longitude }])
        setCapturing(false)
      },
      (err) => {
        setError(err.message)
        setCapturing(false)
      },
    )
  }

  function addPointAt(latlng) {
    setPoints((prev) => [...prev, { lat: latlng.lat, lng: latlng.lng }])
  }

  function movePoint(index, latlng) {
    setPoints((prev) => prev.map((p, i) => (i === index ? { lat: latlng.lat, lng: latlng.lng } : p)))
  }

  function undoLastPoint() {
    setPoints((prev) => prev.slice(0, -1))
  }

  function addTypedPoints() {
    const { points: typed, error: parseError } = parseCoordinates(coordText)
    setError(parseError ?? null)
    if (typed) {
      setPoints((prev) => [...prev, ...typed])
      setCoordText('')
    }
  }

  function reset() {
    setPoints([])
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      const areaHectares = calculatePolygonAreaHectares(points)
      const updated = await updateFieldBoundary(fieldId, { polygonCoords: points, areaHectares })
      onSaved?.(updated)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const area = points.length >= 3 ? calculatePolygonAreaHectares(points) : null

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">
        In the field: walk to each corner and tap "Add Point (GPS)" there. At a desk: click
        directly on the map to place each corner instead, and drag a corner to fine-tune it. You need at least 3 points.
      </p>

      <MapView size="large" boundaryPoints={points} onMapClick={addPointAt} onPointMove={movePoint} />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addPoint}
          disabled={capturing}
          className="rounded bg-green-700 px-3 py-2 text-sm text-white hover:bg-green-600 disabled:opacity-50"
        >
          {capturing ? 'Getting location...' : `Add Point (GPS) — ${points.length} so far`}
        </button>
        <button
          type="button"
          onClick={undoLastPoint}
          disabled={points.length === 0}
          className="rounded border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
        >
          Undo Last Point
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={points.length === 0}
          className="rounded border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded border p-3">
        <label htmlFor="boundary-coordinates" className="text-sm font-medium">Or type the coordinates</label>
        <p className="text-xs text-gray-500">One "latitude, longitude" pair per line, in order around the field. A box needs 4 pairs. You can add as many as the shape needs.</p>
        <textarea
          id="boundary-coordinates"
          rows={4}
          value={coordText}
          onChange={(e) => setCoordText(e.target.value)}
          placeholder={'7.073100, 125.598600\n7.073100, 125.599200\n7.072600, 125.599200\n7.072600, 125.598600'}
          className="w-full rounded border p-2 font-mono text-sm"
        />
        <button type="button" onClick={addTypedPoints} disabled={!coordText.trim()} className="w-fit rounded border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
          Add These Points
        </button>
      </div>

      {area !== null && <p className="text-sm text-gray-700">Estimated area: {area} hectares</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={points.length < 3 || saving}
        className="w-fit rounded bg-green-800 px-3 py-2 text-sm text-white hover:bg-green-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Boundary'}
      </button>
    </div>
  )
}
