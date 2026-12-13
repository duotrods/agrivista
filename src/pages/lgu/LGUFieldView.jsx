import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ARFieldView } from '../../components/ar/ARFieldView'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { FieldNotes } from '../../components/fields/FieldNotes'
import { FieldReportsLGU } from '../../components/fields/FieldReportsLGU'
import { BoundaryDrawer } from '../../components/maps/BoundaryDrawer'
import { MapView } from '../../components/maps/MapView'
import { PinEditor } from '../../components/maps/PinEditor'
import { MediaGallery } from '../../components/media/MediaGallery'
import { MediaUpload } from '../../components/media/MediaUpload'
import { useAuth } from '../../hooks/useAuth'
import { FIELD_STATUS_LABELS, SEED_TYPES } from '../../lib/constants'
import { plantedLabel, varietyLabel } from '../../lib/helpers'
import { listCyclesForField } from '../../services/cropService'
import { REVIEW_OUTCOMES, approveField, getField, returnFieldFromReview } from '../../services/fieldService'
import { listMediaForField } from '../../services/mediaService'
import { createNotification } from '../../services/notificationService'

const REVIEW_PROMPTS = {
  approved: { title: 'Approve this field?', effect: 'will be included in Community', confirmLabel: 'Approve' },
  needs_correction: { title: 'Request a correction?', effect: 'will be sent back with your note', confirmLabel: 'Send request' },
  rejected: { title: 'Reject this field?', effect: 'will be rejected with your note', confirmLabel: 'Reject', danger: true },
}

export function LGUFieldView() {
  const { fieldId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, profile } = useAuth()

  const [field, setField] = useState(null)
  const [media, setMedia] = useState([])
  const [cycles, setCycles] = useState([])
  const [error, setError] = useState(null)
  const [approving, setApproving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showAR, setShowAR] = useState(false)
  const [returning, setReturning] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [confirming, setConfirming] = useState(null)
  const [editing, setEditing] = useState(null) // 'pin' | 'boundary' while staff edit the location
  const mapFirst = Boolean(location.state?.mapFirst)

  useEffect(() => {
    getField(fieldId).then(setField).catch((err) => setError(err.message))
    listMediaForField(fieldId).then(setMedia).catch((err) => setError(err.message))
    listCyclesForField(fieldId).then(setCycles).catch((err) => setError(err.message))
  }, [fieldId])

  async function handleRefresh() {
    setRefreshing(true)
    setError(null)
    try {
      setField(await getField(fieldId))
    } catch (err) {
      setError(err.message)
    } finally {
      setRefreshing(false)
    }
  }

  async function handleApprove() {
    setApproving(true)
    setError(null)
    try {
      const updated = await approveField({ fieldId, approvedBy: user.id, reviewedUpdatedAt: field.updated_at })
      setField(updated)
      await createNotification({
        userId: updated.farmer_id,
        title: 'Field approved',
        message: `Your field "${updated.field_name}" was approved by LGU staff. Its data is now included in Community.`,
        type: 'success',
        link: `/fields/${updated.id}`,
      }).catch(() => setError('Field approved, but the farmer notification could not be sent.'))
    } catch (err) {
      setError(err.message)
    } finally {
      setApproving(false)
    }
  }

  async function handleReturn(outcome) {
    setReturning(outcome)
    setError(null)
    try {
      const updated = await returnFieldFromReview({ fieldId, reviewedBy: user.id, reviewedUpdatedAt: field.updated_at, outcome, note: reviewNote })
      setField(updated)
      setReviewNote('')
      await createNotification({
        userId: updated.farmer_id,
        title: REVIEW_OUTCOMES[outcome].title,
        message: outcome === 'rejected'
          ? `Your field "${updated.field_name}" was rejected by LGU staff: ${updated.review_note}`
          : `Your field "${updated.field_name}" needs corrections before approval: ${updated.review_note}`,
        type: REVIEW_OUTCOMES[outcome].type,
        link: `/fields/${updated.id}`,
      }).catch(() => setError('Review saved, but the farmer notification could not be sent.'))
    } catch (err) {
      setError(err.message)
    } finally {
      setReturning(null)
    }
  }

  async function handleConfirm() {
    await (confirming === 'approved' ? handleApprove() : handleReturn(confirming))
    setConfirming(null)
  }

  if (!field) {
    return <div className="p-8 text-center text-gray-500">{error ?? 'Loading...'}</div>
  }

  const isStaff = profile?.role === 'lgu_staff' && profile.is_active
  const hasPin = field.latitude != null
  const map = editing ? (
    <div className="mt-4">
      {editing === 'pin'
        ? <PinEditor field={field} onSaved={(updated) => { setField(updated); setEditing(null) }} />
        : <BoundaryDrawer fieldId={fieldId} initialPoints={field.polygon_coords ?? []} onSaved={(updated) => { setField(updated); setEditing(null) }} />}
      <button type="button" onClick={() => setEditing(null)} className="mt-2 rounded border px-3 py-2 text-sm hover:bg-gray-50">Cancel</button>
    </div>
  ) : (
    <div className="mt-4">
      {/* In map-first mode the popup's "View details" opens this page again without the state, showing the details. */}
      <MapView fields={[field]} boundaryPoints={field.polygon_coords ?? []} size={mapFirst ? 'fit' : 'default'} fieldLinkBase={mapFirst ? '/lgu/fields' : null} openPopup={mapFirst} />
    </div>
  )

  return (
    <div className="page-container detail-page">
      <Link
        to="/lgu/fields"
        onClick={(e) => {
          // Return to whichever page opened this field (Verify Fields, Reports, ...).
          // A direct visit has no in-app history, so fall back to the fields list.
          if (location.key !== 'default') {
            e.preventDefault()
            navigate(-1)
          }
        }}
        className="text-sm text-green-700 hover:underline"
      >
        &larr; Back
      </Link>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      <ConfirmDialog
        open={Boolean(confirming)}
        title={REVIEW_PROMPTS[confirming]?.title}
        message={`"${field.field_name}" ${REVIEW_PROMPTS[confirming]?.effect}, and the farmer will be notified.`}
        confirmLabel={REVIEW_PROMPTS[confirming]?.confirmLabel}
        danger={REVIEW_PROMPTS[confirming]?.danger}
        busy={approving || Boolean(returning)}
        onConfirm={handleConfirm}
        onCancel={() => setConfirming(null)}
      />
      {showAR && <ARFieldView fields={[field]} linkBase="/lgu/fields" onClose={() => setShowAR(false)} />}
      <div className="mt-2 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-green-800">{field.field_name}</h1>
          <p className="text-sm text-gray-600">
            {field.purok ?? '—'} · Field status: {FIELD_STATUS_LABELS[field.field_status] ?? field.field_status}
            {field.area_hectares != null && ` · ${field.area_hectares} ha`}
          </p>
        </div>
        <button type="button" onClick={() => setShowAR(true)} className="rounded border border-green-700 px-3 py-2 text-sm text-green-700 hover:bg-green-50">View in AR</button>
        {field.is_verified ? (
          <span className="rounded bg-green-100 px-3 py-1 text-sm text-green-800">Approved by LGU</span>
        ) : field.review_status === 'rejected' ? (
          <span className="rounded bg-red-100 px-3 py-1 text-sm text-red-800">Rejected</span>
        ) : field.review_status === 'needs_correction' ? (
          <span className="rounded bg-orange-100 px-3 py-1 text-sm text-orange-800">Needs correction</span>
        ) : (
          <span className="rounded bg-amber-100 px-3 py-1 text-sm text-amber-800">Pending LGU approval</span>
        )}
      </div>

      {mapFirst ? map : (
        <>
          <section className="mt-6 rounded border p-4">
            <h2 className="mb-2 text-lg font-medium">Submitted Field Information</h2>
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              {[
                ['Owner name', field.owner_name],
                ['Maintainer name', field.maintainer_name],
                ['Area (hectares)', field.area_hectares],
                ['Purok', field.purok],
                [plantedLabel(field.planting_date), field.planting_date],
                ['Estimated harvest', field.expected_harvest],
                ['Inbred / Hybrid', SEED_TYPES.find((type) => type.value === field.seed_type)?.label],
                ['Field status', FIELD_STATUS_LABELS[field.field_status] ?? field.field_status],
                ['Crop variety', varietyLabel(field)],
                ['Soil type', field.soil_type],
                ['Irrigation type', field.irrigation_type],
                ['GPS coordinates', hasPin ? `${field.latitude}, ${field.longitude}` : 'Not set yet. Add the pin below.'],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="mt-1 break-words font-medium">{value ?? 'Not provided'}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-gray-600">
              {field.is_verified
                ? 'This field is approved and included in Community. Changes to its information require a new review.'
                : 'Review the submitted information before approving. Pending field data is excluded from Community.'}
            </p>
            {field.review_note && !field.is_verified && (
              <p className="mt-3 rounded border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                Your note to the farmer: {field.review_note}
              </p>
            )}
            {!field.is_verified && isStaff && (
              <textarea
                aria-label="Note to farmer"
                placeholder="Note to farmer (required to reject or request correction)"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                className="mt-3 w-full rounded border p-2 text-sm"
              />
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {!field.is_verified && isStaff && (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirming('approved')}
                    disabled={approving || refreshing || returning || !hasPin}
                    className="rounded bg-green-700 px-3 py-2 text-sm text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    {approving ? 'Approving...' : 'Approve for Community'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming('needs_correction')}
                    disabled={approving || refreshing || returning || !reviewNote.trim()}
                    className="rounded border border-orange-600 px-3 py-2 text-sm text-orange-700 disabled:opacity-50"
                  >
                    {returning === 'needs_correction' ? 'Sending...' : 'Request Correction'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming('rejected')}
                    disabled={approving || refreshing || returning || !reviewNote.trim()}
                    className="rounded border border-red-600 px-3 py-2 text-sm text-red-700 disabled:opacity-50"
                  >
                    {returning === 'rejected' ? 'Rejecting...' : 'Reject'}
                  </button>
                </>
              )}
              <button type="button" onClick={handleRefresh} disabled={refreshing || approving} className="rounded border px-3 py-2 text-sm disabled:opacity-50">
                {refreshing ? 'Refreshing...' : 'Refresh Details'}
              </button>
            </div>
            {!field.is_verified && isStaff && !hasPin && <p className="mt-2 text-sm text-amber-700">Set the field's pin on the map before approving it.</p>}
          </section>

          {map}
          {isStaff && !editing && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setEditing('pin')} className="tb-btn">{hasPin ? 'Move pin' : 'Set pin on map'}</button>
              <button type="button" onClick={() => setEditing('boundary')} className="tb-btn">{field.polygon_coords ? 'Redraw boundary' : 'Draw boundary'}</button>
              {field.is_verified && <span className="text-sm text-gray-600">Changing the location returns this field to pending review.</span>}
            </div>
          )}

          <section className="mt-6 rounded border p-4">
            <h2 className="mb-2 text-lg font-medium">Crop Cycles</h2>
            {cycles.length === 0 && <p className="text-sm text-gray-500">No crop cycles recorded.</p>}
            <ul className="flex flex-col gap-1 text-sm">
              {cycles.map((cycle) => (
                <li key={cycle.id}>
                  {cycle.season} {cycle.year} — {cycle.status}
                  {cycle.crop_variety && ` · ${cycle.crop_variety}`}
                  {cycle.yield_kg && ` · ${cycle.yield_kg} kg`}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6 rounded border p-4">
            <h2 className="mb-2 text-lg font-medium">Photos, 360° &amp; Video</h2>
            {isStaff && <MediaUpload fieldId={fieldId} onUploaded={(m) => setMedia((prev) => [m, ...prev])} />}
            <MediaGallery media={media} />
          </section>

          <section className="mt-6 rounded border p-4">
            <h2 className="mb-2 text-lg font-medium">Notes</h2>
            <FieldNotes fieldId={fieldId} readOnly />
          </section>

          <section className="mt-6 rounded border p-4">
            <h2 className="mb-2 text-lg font-medium">Monitoring Reports</h2>
            <FieldReportsLGU fieldId={fieldId} />
          </section>
        </>
      )}
    </div>
  )
}
