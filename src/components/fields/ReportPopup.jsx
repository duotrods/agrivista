import { Drawer } from '../common/Drawer'
import { ToolbarIcon } from '../dashboard/ToolbarIcon'
import { FIELD_STATUS_LABELS } from '../../lib/constants'
import { CONDITIONS } from '../../lib/fieldConditions'
import { varietyLabel } from '../../lib/helpers'

const date = (value) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })

// Everything known about one monitoring report, shown to LGU staff in a centred popup.
export function ReportPopup({ report, error, validating, onValidate, onReject, onClose }) {
  const reviewed = report.status === 'reviewed'
  const rejected = report.status === 'rejected'
  const reviewer = report.reviewer?.full_name ? ` by ${report.reviewer.full_name}` : ''
  const reviewedOn = report.reviewed_at ? ` on ${date(report.reviewed_at)}` : ''
  const [, condition, conditionColor] = CONDITIONS.find(([value]) => value === report.field_condition) ?? []
  const facts = [
    ['user', 'Farmer', report.submitter?.full_name],
    ['pin', 'Purok', report.field?.purok],
    ['calendar', 'Report date', date(report.report_date ?? report.created_at)],
    ['clock', 'Submitted on', date(report.created_at)],
    ['sprout', 'Field status', FIELD_STATUS_LABELS[report.field_status] ?? report.field_status],
    ['pulse', 'Field condition', condition && <><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: conditionColor }} />{condition}</>],
    ['area', 'Area', report.field?.area_hectares != null && `${report.field.area_hectares} ha`],
    ['grain', 'Crop variety', varietyLabel(report.field)],
  ]

  return (
    <Drawer
      centered
      title={report.field?.field_name ?? 'Unknown field'}
      onClose={onClose}
      busy={validating}
      footer={
        <>
          <button type="button" autoFocus onClick={onClose} disabled={validating} className="btn-secondary">Close</button>
          {report.status === 'submitted' && <button type="button" onClick={onReject} disabled={validating} className="btn-secondary text-red-700">Reject</button>}
          {report.status === 'submitted' && <button type="button" onClick={onValidate} disabled={validating} className="btn-primary disabled:opacity-50">{validating ? 'Validating...' : 'Validate'}</button>}
        </>
      }
    >
      <p className={`report-status ${reviewed ? 'is-done' : ''} ${rejected ? 'is-rejected' : ''}`}>
        <ToolbarIcon name={rejected ? 'reject' : reviewed ? 'check' : 'clock'} />
        {rejected ? `Rejected${reviewer}${reviewedOn}` : reviewed ? `Validated${reviewer}${reviewedOn}` : 'Waiting for LGU validation'}
      </p>
      {rejected && report.review_note && <p className="report-text mt-2"><strong>Reason:</strong> {report.review_note}</p>}
      <dl className="report-facts">
        {facts.map(([icon, name, value]) => (
          <div key={name}>
            <span className="report-icon"><ToolbarIcon name={icon} /></span>
            <div className="min-w-0">
              <dt>{name}</dt>
              <dd>{value || 'Not provided'}</dd>
            </div>
          </div>
        ))}
      </dl>
      <h3 className="report-heading"><ToolbarIcon name="note" />Farmer&rsquo;s remarks</h3>
      <p className="report-text">{report.summary}</p>
      {report.harvest_info && (
        <>
          <h3 className="report-heading"><ToolbarIcon name="grain" />Harvest information</h3>
          <p className="report-text">{report.harvest_info}</p>
        </>
      )}
      <h3 className="report-heading"><ToolbarIcon name="photo" />Photo</h3>
      {report.photo_url ? (
        <a href={report.photo_url} target="_blank" rel="noreferrer" title="Open full size">
          <img src={report.photo_url} alt="Report photo" className="max-h-80 w-full rounded-lg border object-contain" />
        </a>
      ) : <p className="report-text">No photo attached.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </Drawer>
  )
}
