import { useState } from 'react'
import { updateFieldLocation } from '../../services/fieldService'
import { MapView } from './MapView'

// LGU staff place or move a field's pin: click the map, or drag the pin to fine-tune it.
export function PinEditor({ field, onSaved }) {
  const [pin, setPin] = useState(field.latitude != null ? { lat: Number(field.latitude), lng: Number(field.longitude) } : null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      onSaved(await updateFieldLocation(field.id, { latitude: pin.lat, longitude: pin.lng }))
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">Click the map where the field is, then drag the pin to fine-tune it.</p>
      <MapView size="large" pin={pin} boundaryPoints={field.polygon_coords ?? []} onMapClick={(latlng) => setPin({ lat: latlng.lat, lng: latlng.lng })} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="button" onClick={handleSave} disabled={!pin || saving} className="w-fit rounded bg-green-800 px-3 py-2 text-sm text-white hover:bg-green-700 disabled:opacity-50">
        {saving ? 'Saving...' : 'Save Pin'}
      </button>
    </div>
  )
}
