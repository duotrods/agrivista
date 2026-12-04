import { ConfirmDialog } from '../common/ConfirmDialog'

// Asks LGU staff to confirm before a monitoring report is marked validated. Open while `report` is set.
export function ValidateReportDialog({ report, busy, onConfirm, onCancel }) {
  const name = report?.field?.field_name
  return (
    <ConfirmDialog
      open={Boolean(report)}
      title="Validate this report?"
      message={`${name ? `The report for "${name}"` : 'This report'} will be marked as validated and the farmer will be notified.`}
      confirmLabel="Validate"
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
