import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ToolbarIcon } from '../../components/dashboard/ToolbarIcon'
import { Select } from '../../components/common/Select'
import { PageHeader } from '../../components/layout/PageHeader'
import { FIELD_STATUSES, FIELD_STATUS_LABELS, PUROKS } from '../../lib/constants'
import { listAllFields } from '../../services/fieldService'
import { reviewBadge } from '../../lib/reviewBadge'

const VIEWS = [
  ['list', 'List', 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'],
  ['grid', 'Grid', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  ['table', 'Table', 'M3 5h18v14H3zM3 10h18M9 5v14'],
]
const VIEW_KEY = 'agrivista.riceFieldsView'

function readView() {
  try {
    const saved = localStorage.getItem(VIEW_KEY)
    return VIEWS.some(([id]) => id === saved) ? saved : 'list'
  } catch { return 'list' }
}

// Fields opened from this page show the map first, with the details behind a button.
const MAP_FIRST = { mapFirst: true }

const reviewKey = (f) => (f.is_verified ? 'approved' : f.review_status ?? 'pending')

export function RiceFields() {
  const [fields, setFields] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [purok, setPurok] = useState('')
  const [status, setStatus] = useState('')
  const [review, setReview] = useState('')
  const [view, setView] = useState(readView)
  const navigate = useNavigate()

  useEffect(() => {
    listAllFields().then(setFields).catch((err) => setError(err.message)).finally(() => setLoading(false))
  }, [])

  function changeView(next) {
    setView(next)
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* storage unavailable */ }
  }

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return fields.filter((f) => (!purok || f.purok === purok) && (!status || f.field_status === status) && (!review || reviewKey(f) === review)
      && (!term || [f.field_name, f.farmer?.full_name].some((v) => v?.toLowerCase().includes(term))))
  }, [fields, search, purok, status, review])

  return (
    <div className="page-container">
      <PageHeader title="Rice fields" description="All registered rice fields in Barangay Caganganan." />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        <input type="search" aria-label="Search fields" placeholder="Search field or farmer" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56 rounded border px-3 py-2 text-sm" />
        <Select aria-label="Filter by purok" value={purok} onChange={(e) => setPurok(e.target.value)} className="rounded border px-3 py-2 text-sm">
          <option value="">All puroks</option>
          {PUROKS.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <Select aria-label="Filter by field status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border px-3 py-2 text-sm">
          <option value="">All field statuses</option>
          {FIELD_STATUSES.map((s) => <option key={s} value={s}>{FIELD_STATUS_LABELS[s]}</option>)}
        </Select>
        <Select aria-label="Filter by review status" value={review} onChange={(e) => setReview(e.target.value)} className="rounded border px-3 py-2 text-sm">
          <option value="">All review statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="needs_correction">Needs correction</option>
          <option value="rejected">Rejected</option>
        </Select>
        <div className="ml-auto flex overflow-hidden rounded border border-[#d6ded5] bg-white" role="group" aria-label="View as">
          {VIEWS.map(([id, label, path]) => (
            <button key={id} type="button" onClick={() => changeView(id)} aria-pressed={view === id} title={`${label} view`}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm ${view === id ? 'bg-green-50 font-semibold text-green-700' : 'text-gray-600 hover:bg-gray-50'}`}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>
      {loading && <p className="text-gray-500">Loading fields...</p>}
      {!loading && visible.length === 0 && <p className="text-gray-500">No fields match these filters.</p>}
      {view === 'grid' && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((field) => {
            const [text, tone] = reviewBadge(field)
            return (
              <li key={field.id} className="relative flex flex-col gap-2 rounded border bg-white p-4 hover:border-green-600">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/lgu/fields/${field.id}`} state={MAP_FIRST} className="min-w-0 truncate font-medium text-green-700 after:absolute after:inset-0 hover:underline">{field.field_name}</Link>
                  <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${tone}`}>{text}</span>
                </div>
                <p className="text-sm text-gray-600">{field.farmer?.full_name ?? 'Unknown farmer'}</p>
                <p className="text-xs text-gray-500">{field.purok ?? '—'} · {FIELD_STATUS_LABELS[field.field_status] ?? field.field_status}{field.area_hectares != null && ` · ${field.area_hectares} ha`}</p>
              </li>
            )
          })}
        </ul>
      )}
      {view === 'table' && visible.length > 0 && (
        <section className="dash-card">
          <div className="dash-card-head">
            <h2>Field directory</h2>
            <span>{visible.length} of {fields.length}</span>
          </div>
          <table className="dash-table is-text responsive-table">
            <thead>
              <tr><th>Field</th><th>Farmer</th><th>Purok</th><th>Field status</th><th>Area</th><th>Review</th><th className="cell-actions">Actions</th></tr>
            </thead>
            <tbody>
              {visible.map((field) => {
                const [text, tone] = reviewBadge(field)
                return (
                  <tr key={field.id} className="cursor-pointer" onClick={(e) => { if (!e.target.closest('a')) navigate(`/lgu/fields/${field.id}`, { state: MAP_FIRST }) }}>
                    <td data-label="Field"><Link to={`/lgu/fields/${field.id}`} state={MAP_FIRST} className="dash-list-title">{field.field_name}</Link></td>
                    <td data-label="Farmer">{field.farmer?.full_name ?? 'Unknown farmer'}</td>
                    <td data-label="Purok">{field.purok ?? '—'}</td>
                    <td data-label="Field status"><span className="status-pill">{FIELD_STATUS_LABELS[field.field_status] ?? field.field_status}</span></td>
                    <td data-label="Area">{field.area_hectares != null ? `${field.area_hectares} ha` : '—'}</td>
                    <td data-label="Review"><span className={`stat-pill ${tone}`}>{text}</span></td>
                    <td data-label="Actions" className="cell-actions">
                      <div className="row-actions"><Link to={`/lgu/fields/${field.id}`} state={MAP_FIRST} className="row-btn"><ToolbarIcon name="eye" />View</Link></div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
      {view === 'list' && <ul className="flex flex-col gap-2">
        {visible.map((field) => {
          const [text, tone] = reviewBadge(field)
          return (
            <li key={field.id} className="relative flex items-center justify-between gap-3 rounded border px-3 py-2 hover:border-green-600">
              <div className="min-w-0">
                <Link to={`/lgu/fields/${field.id}`} state={MAP_FIRST} className="text-green-700 after:absolute after:inset-0 hover:underline">{field.field_name}</Link>
                <p className="text-xs text-gray-500">{field.farmer?.full_name ?? 'Unknown farmer'} · {field.purok ?? '—'} · {FIELD_STATUS_LABELS[field.field_status] ?? field.field_status}</p>
              </div>
              <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${tone}`}>{text}</span>
            </li>
          )
        })}
      </ul>}
    </div>
  )
}
