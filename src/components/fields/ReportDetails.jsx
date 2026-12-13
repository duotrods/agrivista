import { FIELD_STATUS_LABELS } from '../../lib/constants'

const label = (value) => value.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

// Shared read-only view of a monitoring report.
export function ReportDetails({ report }) {
  const facts = [
    report.field_status && `Field status: ${FIELD_STATUS_LABELS[report.field_status] ?? report.field_status}`,
    report.field_condition && `Condition: ${label(report.field_condition)}`,
  ].filter(Boolean)
  return (
    <>
      {facts.length > 0 && <p className="text-xs text-gray-600">{facts.join(' · ')}</p>}
      <p className="mt-1 text-sm">{report.summary}</p>
      {report.status === 'rejected' && report.review_note && <p className="mt-1 text-xs text-red-700">Rejected: {report.review_note}</p>}
      {report.harvest_info && <p className="mt-1 text-xs text-gray-600">Harvest: {report.harvest_info}</p>}
      {report.photo_url && (
        <a href={report.photo_url} target="_blank" rel="noreferrer" className="mt-2 inline-block" title="Open full size">
          <img src={report.photo_url} alt="Report photo" loading="lazy" className="max-h-52 max-w-full rounded-lg border object-cover" />
        </a>
      )}
    </>
  )
}
