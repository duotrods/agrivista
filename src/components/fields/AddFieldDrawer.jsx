import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Drawer } from '../common/Drawer'
import { Select } from '../common/Select'
import { Bisaya, FieldDetailsInputs } from './FieldDetailsInputs'
import { useAuth } from '../../hooks/useAuth'
import { FIELD_STATUSES, FIELD_STATUS_LABELS, PUROKS } from '../../lib/constants'
import { reconcileDates } from '../../lib/helpers'
import { createField } from '../../services/fieldService'

const FORM_ID = 'add-field-form'

// Add Field as a right-hand panel. It is mounted only while open, so closing it resets the form.
export function AddFieldDrawer({ onClose }) {
  const { user, profile } = useAuth()
  const [fieldName, setFieldName] = useState('')
  const [purok, setPurok] = useState(null)
  const [details, setDetails] = useState({
    owner_name: '',
    maintainer_name: '',
    area_hectares: '',
    planting_date: '',
    expected_harvest: '',
    seed_type: '',
    crop_variety: '',
    crop_variety_other: '',
    soil_type: '',
    irrigation_type: '',
  })
  const [fieldStatus, setFieldStatus] = useState('fallow')
  const [dateNote, setDateNote] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  // Every change to the dates or field status goes through here so they cannot contradict each other.
  function update(nextDetails, nextStatus) {
    const fixed = reconcileDates({ plantingDate: nextDetails.planting_date, expectedHarvest: nextDetails.expected_harvest, status: nextStatus })
    setDetails({ ...nextDetails, expected_harvest: fixed.expectedHarvest })
    setFieldStatus(fixed.status)
    setDateNote(fixed.note)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const field = await createField({
        farmerId: user.id,
        fieldName,
        purok: purok ?? profile?.purok ?? null,
        ownerName: details.owner_name,
        maintainerName: details.maintainer_name,
        areaHectares: details.area_hectares,
        plantingDate: details.planting_date,
        expectedHarvest: details.expected_harvest,
        seedType: details.seed_type,
        fieldStatus,
        cropVariety: details.crop_variety,
        cropVarietyOther: details.crop_variety_other,
        soilType: details.soil_type,
        irrigationType: details.irrigation_type,
      })
      navigate(`/fields/${field.id}`)
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <Drawer
      title="Add a new field"
      onClose={onClose}
      busy={submitting}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className="btn-secondary">Cancel</button>
          <button type="submit" form={FORM_ID} disabled={submitting} className="btn-primary disabled:opacity-50">{submitting ? 'Submitting...' : 'Submit for LGU Approval'}</button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col">
        <h3 className="form-section-title">Field information</h3>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="field-name">Field name <span className="text-red-600">*</span><Bisaya>Ngalan sa humayan</Bisaya></label>
            <input id="field-name" autoFocus className="rounded border px-3 py-2" placeholder="e.g. Palayan sa Taas" value={fieldName} onChange={(e) => setFieldName(e.target.value)} required />
          </div>
          <div className="form-field">
            <span>Purok <span className="text-red-600">*</span></span>
            <Select aria-label="Purok" value={purok ?? profile?.purok ?? ''} onChange={(e) => setPurok(e.target.value)} required className="rounded border px-3 py-2 text-sm">
              <option value="">Select purok...</option>
              {PUROKS.map((name) => <option key={name} value={name}>{name}</option>)}
            </Select>
          </div>
        </div>

        <FieldDetailsInputs
          details={details}
          requireSchedule={fieldStatus !== 'fallow' && fieldStatus !== 'land_prep'}
          dateNote={dateNote}
          onChange={(name, value) => update({ ...details, [name]: value }, fieldStatus)}
        >
          <div className="form-field">
            <span>Field status<Bisaya>Kahimtang sa humayan</Bisaya></span>
            <Select aria-label="Field status" value={fieldStatus} onChange={(e) => update(details, e.target.value)} className="rounded border px-3 py-2 text-sm">
              {FIELD_STATUSES.map((status) => <option key={status} value={status}>{FIELD_STATUS_LABELS[status]}</option>)}
            </Select>
          </div>
        </FieldDetailsInputs>

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        <p className="mt-5 text-xs text-gray-500">LGU staff will mark your field on the map for you. Your field will be pending review, and its data will appear in Community only after LGU staff approve it.</p>
      </form>
    </Drawer>
  )
}
