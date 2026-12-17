import { ToolbarIcon } from '../dashboard/ToolbarIcon'

export function SearchBox({ label, placeholder, value, onChange }) {
  return (
    <div className="toolbar toolbar-start">
      <div className="tb-group">
        <span className="tb-icon"><ToolbarIcon name="search" /></span>
        <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="tb-input" />
      </div>
    </div>
  )
}

/** True when any of the values contains the typed text, ignoring case. */
export const matches = (query, ...values) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase())
