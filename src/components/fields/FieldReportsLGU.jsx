import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { ReportDetails } from './ReportDetails'
import { ReviewReportDialog } from './ReviewReportDialog'
import { reportStatus } from '../../lib/reportStatus'
import { listReportsForField, reviewReport } from '../../services/reportService'

export function FieldReportsLGU({ fieldId }) {
  const { user } = useAuth()
  const [reports, setReports] = useState([])
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [validating, setValidating] = useState(false)

  useEffect(() => {
    listReportsForField(fieldId).then(setReports).catch((err) => setError(err.message))
  }, [fieldId])

  async function handleReview(reportId, status, note) {
    setValidating(true)
    setError(null)
    try {
      const updated = await reviewReport(reportId, user.id, { status, note })
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    } catch (err) {
      setError(err.message)
    } finally {
      setValidating(false)
      setConfirm(null)
    }
  }

  return (
    <div>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <ul className="flex flex-col gap-2">
        {reports.length === 0 && (
          <li className="text-sm text-gray-500">No reports submitted by this farmer yet.</li>
        )}
        {reports.map((r) => (
          <li key={r.id} className="rounded bg-gray-50 p-2 text-sm">
            <ReportDetails report={r} />
            <div className="mt-1 flex items-center justify-between">
              <p className="text-xs text-gray-500">
                {new Date(r.report_date ?? r.created_at).toLocaleDateString()} ·{' '}
                <span className={`rounded px-1.5 py-0.5 ${reportStatus(r).tone}`}>{reportStatus(r).label}</span>
              </p>
              {r.status === 'submitted' && (
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setConfirm({ id: r.id, action: 'validate' })} className="rounded border px-2 py-0.5 text-xs hover:bg-white">Validate</button>
                  <button type="button" onClick={() => setConfirm({ id: r.id, action: 'reject' })} className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-white">Reject</button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ReviewReportDialog review={confirm && { report: reports.find((r) => r.id === confirm.id), action: confirm.action }} busy={validating} onConfirm={(note) => handleReview(confirm.id, confirm.action === 'reject' ? 'rejected' : 'reviewed', note)} onCancel={() => setConfirm(null)} />
    </div>
  )
}
