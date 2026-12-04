import { PageHeader } from '../../components/layout/PageHeader'
import { useEffect, useState } from 'react'
import { ReportDetails } from '../../components/fields/ReportDetails'
import { ReportPopup } from '../../components/fields/ReportPopup'
import { ValidateReportDialog } from '../../components/fields/ValidateReportDialog'
import { useAuth } from '../../hooks/useAuth'
import { listAllReports, markReportReviewed } from '../../services/reportService'

export function Reports() {
  const { user, profile } = useAuth()
  const [reports, setReports] = useState([])
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [validating, setValidating] = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const selected = reports.find((r) => r.id === openId)

  useEffect(() => {
    listAllReports().then(setReports).catch((err) => setError(err.message))
  }, [])

  async function handleReview(reportId) {
    setValidating(true)
    setError(null)
    try {
      const updated = await markReportReviewed(reportId, user.id)
      const reviewer = { full_name: profile?.full_name }
      setReports((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated, reviewer } : r)))
    } catch (err) {
      setError(err.message)
    } finally {
      setValidating(false)
    }
  }

  async function handleConfirm() {
    await handleReview(confirmId)
    setConfirmId(null)
  }

  return (
    <div className="page-container">
      <PageHeader title="Monitoring reports" description="Reports submitted by farmers for validation and follow-up." />
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <section className="dash-card">
        <div className="dash-card-head"><h2>Reports from farmers</h2><span>{reports.length} {reports.length === 1 ? 'report' : 'reports'}</span></div>
        {reports.length === 0 && <p className="dash-empty">No reports submitted yet.</p>}
        <ul className="dash-list">
          {reports.map((r) => (
            <li key={r.id} className="is-clickable">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {/* The title button stretches over the whole card, so clicking anywhere opens the report. */}
                  <button type="button" aria-haspopup="dialog" onClick={() => { setError(null); setOpenId(r.id) }} className="dash-list-title text-left after:absolute after:inset-0">{r.field?.field_name ?? 'Unknown field'}</button>
                  <p className="dash-list-meta">
                    {r.submitter?.full_name ?? 'Unknown farmer'} · {r.field?.purok ?? '—'} · {new Date(r.report_date ?? r.created_at).toLocaleDateString()}
                  </p>
                </div>
                <span className={`stat-pill shrink-0 ${r.status === 'reviewed' ? 'tone-green' : 'tone-amber'}`}>{r.status === 'reviewed' ? 'validated' : 'submitted'}</span>
              </div>
              <div className="mt-2"><ReportDetails report={r} /></div>
              {r.status !== 'reviewed' && (
                <div className="mt-3"><button type="button" onClick={() => setConfirmId(r.id)} disabled={validating} className="row-btn is-edit relative z-10">Validate</button></div>
              )}
            </li>
          ))}
        </ul>
      </section>
      {selected && <ReportPopup report={selected} error={error} validating={validating} onValidate={() => setConfirmId(selected.id)} onClose={() => setOpenId(null)} />}
      <ValidateReportDialog report={reports.find((r) => r.id === confirmId)} busy={validating} onConfirm={handleConfirm} onCancel={() => setConfirmId(null)} />
    </div>
  )
}
