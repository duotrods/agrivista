import { Select } from '../common/Select'
import { CROP_VARIETIES, IRRIGATION_TYPES, SEED_TYPES, SOIL_TYPES } from '../../lib/constants'
import { formatRange, harvestRange, localToday, plantedLabel } from '../../lib/helpers'

const NOT_AVAILABLE = 'N/A'

// Small Bisaya line under a field name, for farmers who read little English.
export const Bisaya = ({ children }) => <span lang="ceb" className="block text-xs font-normal italic text-gray-500">{children}</span>

const BISAYA = {
  owner_name: 'Ngalan sa tag-iya',
  maintainer_name: 'Ngalan sa nag-atiman',
  crop_variety: 'Klase sa humay',
  soil_type: 'Klase sa yuta',
  irrigation_type: 'Klase sa patubig',
}

// A required name, with an N/A box for when there is no owner or maintainer to name.
function NameField({ name, label, details, onChange }) {
  const notAvailable = details[name] === NOT_AVAILABLE
  return (
    <div className="form-field">
      <label htmlFor={name}>{label} <span className="text-red-600">*</span><Bisaya>{BISAYA[name]}</Bisaya></label>
      <input
        id={name}
        type="text"
        name={name}
        required
        disabled={notAvailable}
        value={details[name]}
        onChange={(e) => onChange(name, e.target.value)}
        className="w-full rounded border px-3 py-2 text-sm disabled:bg-gray-100 disabled:text-gray-500"
      />
      <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-sm font-normal text-gray-700">
        <input type="checkbox" checked={notAvailable} onChange={(e) => onChange(name, e.target.checked ? NOT_AVAILABLE : '')} />
        N/A
      </label>
    </div>
  )
}

// `requireSchedule`: planting and harvest dates feed the LGU harvest numbers, so they are
// required once the crop is planted (not for fallow or land-preparation fields).
export function FieldDetailsInputs({ details, onChange, requireSchedule = false, dateNote = '', children }) {
  const harvest = harvestRange(details.planting_date, details.crop_variety)
  return (
    <div className="form-grid">
      <NameField name="owner_name" label="Owner name" details={details} onChange={onChange} />
      <NameField name="maintainer_name" label="Maintainer name" details={details} onChange={onChange} />
      <label className="form-field">
        <span>Area (hectares) <span className="text-red-600">*</span><Bisaya>Gidak-on sa humayan (ektarya)</Bisaya></span>
        <input
          type="number"
          name="area_hectares"
          required
          min="0"
          max="9999.99"
          step="0.01"
          value={details.area_hectares}
          onChange={(e) => onChange('area_hectares', e.target.value)}
          className="w-full rounded border px-3 py-2 text-sm"
        />
        <span className="form-hint">Saving a field boundary recalculates this area.</span>
      </label>
      <div className="form-field">
        <span>Inbred / Hybrid <span className="text-red-600">*</span><Bisaya>Klase sa binhi</Bisaya></span>
        <Select
          aria-label="Inbred / Hybrid"
          name="seed_type"
          required
          value={details.seed_type}
          onChange={(e) => onChange('seed_type', e.target.value)}
          className="w-full rounded border px-3 py-2 text-sm"
        >
          <option value="">Select seed type...</option>
          {SEED_TYPES.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </Select>
      </div>
      <div className="form-field">
        <label htmlFor="planting_date">{plantedLabel(details.planting_date)}{requireSchedule && <span className="text-red-600"> *</span>}<Bisaya>{details.planting_date > localToday() ? 'Petsa nga pagatanoman' : 'Petsa sa pagtanom'}</Bisaya></label>
        <input
          id="planting_date"
          type="date"
          name="planting_date"
          required={requireSchedule}
          value={details.planting_date}
          onChange={(e) => onChange('planting_date', e.target.value)}
          className="w-full rounded border px-3 py-2 text-sm"
        />
        {dateNote && <span role="status" className="text-sm font-normal text-amber-700">{dateNote}</span>}
      </div>
      <div className="form-field">
        <label htmlFor="estimated_harvest">Estimated harvest<Bisaya>Gibanabana nga petsa sa ani</Bisaya></label>
        <output id="estimated_harvest" className="rounded border bg-gray-100 px-3 py-2 text-sm text-gray-700">
          {harvest ? formatRange(harvest) : 'Choose the planting date and crop variety'}
        </output>
        <span className="form-hint">Worked out for you. The real harvest can differ.</span>
      </div>
      {[
        { name: 'crop_variety', label: 'Crop variety', options: CROP_VARIETIES },
        { name: 'soil_type', label: 'Soil type', options: SOIL_TYPES },
        { name: 'irrigation_type', label: 'Irrigation type', options: IRRIGATION_TYPES },
      ].map(({ name, label, options }) => (
        <div key={name} className="form-field">
          <span>{label} <span className="text-red-600">*</span><Bisaya>{BISAYA[name]}</Bisaya></span>
          <Select
            aria-label={label}
            name={name}
            required
            value={details[name]}
            onChange={(e) => onChange(name, e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          >
            <option value="">Select {label.toLowerCase()}...</option>
            {options.map((option) => <option key={option} value={option}>{option}</option>)}
          </Select>
          {name === 'crop_variety' && details.crop_variety === 'Other' && (
            <input
              type="text"
              name="crop_variety_other"
              aria-label="Other crop variety"
              placeholder="Type the crop variety"
              required
              maxLength={100}
              value={details.crop_variety_other ?? ''}
              onChange={(e) => onChange('crop_variety_other', e.target.value)}
              className="mt-2 w-full rounded border px-3 py-2 text-sm"
            />
          )}
        </div>
      ))}
      {children}
    </div>
  )
}
