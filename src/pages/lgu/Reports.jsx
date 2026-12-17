import { SearchBox, matches } from '../../components/common/SearchBox'
import { PageHeader } from '../../components/layout/PageHeader'
import { useEffect, useState } from 'react'
import { ReportDetails } from '../../components/fields/ReportDetails'
import { ReportPopup } from '../../components/fields/ReportPopup'
import { ReviewReportDialog } from '../../components/fields/ReviewReportDialog'
import { reportStatus } from '../../lib/reportStatus'
import { useAuth } from '../../hooks/useAuth'
import { listAllReports, reviewReport } from '../../services/reportService'

export function Reports() {
  const { user, profile } = useAuth()
  const [reports, setReports] = useState([])
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [validating, setValidating] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [search, setSearch] = useState('')
  const shown = reports.filter((r) => matches(search, r.field?.field_name, r.submitter?.full_name, r.field?.purok, r.field_condition?.replace(/_/g, ' '), reportStatus(r).label))
  const selected = reports.find((r) => r.id === openId)

  useEffect(() => {
    listAllReports().then(setReports).catch((err) => setError(err.message))
  }, [])

  async function handleReview(reportId, status, note) {
    setValidating(true)
    setError(null)
    try {
      const updated = await reviewReport(reportId, user.id, { status, note })
      const reviewer = { full_name: profile?.full_name }
      setReports((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated, reviewer } : r)))
    } catch (err) {
      setError(err.message)
    } finally {
      setValidating(false)
    }
  }

  async function handleConfirm(note) {
    await handleReview(confirm.id, confirm.action === 'reject' ? 'rejected' : 'reviewed', note)
    setConfirm(null)
  }

  return (
    <div className="page-container">
      <PageHeader title="Monitoring reports" description="Reports submitted by farmers for validation and follow-up." />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <SearchBox label="Search reports" placeholder="Search field, farmer, purok, status" value={search} onChange={setSearch} />
      <section className="dash-card mt-4">
        <div className="dash-card-head"><h2>Reports from farmers</h2><span>{shown.length} {shown.length === 1 ? 'report' : 'reports'}</span></div>
        {reports.length === 0 && <p className="dash-empty">No reports submitted yet.</p>}
        {reports.length > 0 && shown.length === 0 && <p className="dash-empty">No reports match your search.</p>}
        <ul className="dash-list">
          {shown.map((r) => (
            <li key={r.id} className="is-clickable">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {/* The title button stretches over the whole card, so clicking anywhere opens the report. */}
                  <button type="button" aria-haspopup="dialog" onClick={() => { setError(null); setOpenId(r.id) }} className="dash-list-title text-left after:absolute after:inset-0">{r.field?.field_name ?? 'Unknown field'}</button>
                  <p className="dash-list-meta">
                    {r.submitter?.full_name ?? 'Unknown farmer'} · {r.field?.purok ?? '—'} · {new Date(r.report_date ?? r.created_at).toLocaleDateString()}
                  </p>
                </div>
                <span className={`stat-pill shrink-0 ${reportStatus(r).tone}`}>{reportStatus(r).label}</span>
              </div>
              <div className="mt-2"><ReportDetails report={r} /></div>
              {r.status === 'submitted' && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setConfirm({ id: r.id, action: 'validate' })} disabled={validating} className="row-btn is-edit relative z-10">Validate</button>
                  <button type="button" onClick={() => setConfirm({ id: r.id, action: 'reject' })} disabled={validating} className="row-btn is-danger relative z-10">Reject</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      {selected && <ReportPopup report={selected} error={error} validating={validating} onValidate={() => setConfirm({ id: selected.id, action: 'validate' })} onReject={() => setConfirm({ id: selected.id, action: 'reject' })} onClose={() => setOpenId(null)} />}
      <ReviewReportDialog review={confirm && { report: reports.find((r) => r.id === confirm.id), action: confirm.action }} busy={validating} onConfirm={handleConfirm} onCancel={() => setConfirm(null)} />
    </div>
  )
}
