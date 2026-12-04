import { useState } from 'react'
import { ConfirmDialog } from '../common/ConfirmDialog'

function Dialog({ review: { report, action }, busy, onConfirm, onCancel }) {
  const [note, setNote] = useState('')
  const rejecting = action === 'reject'
  const name = report.field?.field_name
  const subject = name ? `The report for "${name}"` : 'This report'
  return (
    <ConfirmDialog
      open
      title={rejecting ? 'Reject this report?' : 'Validate this report?'}
      message={rejecting
        ? `${subject} will be rejected and the farmer will be told why. Rejected reports are left out of the charts and counts.`
        : `${subject} will be marked as validated and the farmer will be notified.`}
      confirmLabel={rejecting ? 'Reject' : 'Validate'}
      danger={rejecting}
      busy={busy}
      confirmDisabled={rejecting && !note.trim()}
      onConfirm={() => onConfirm(note)}
      onCancel={onCancel}
    >
      {rejecting && (
        <textarea
          aria-label="Reason for rejecting"
          placeholder="Reason for rejecting (the farmer will see this)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="mt-3 w-full rounded border p-2 text-sm"
        />
      )}
    </ConfirmDialog>
  )
}

// Asks LGU staff to confirm validating or rejecting a report. `review` is { report, action } or null.
// Rejecting needs a reason. Remounts per report and action, so a typed reason never carries over.
export function ReviewReportDialog({ review, ...rest }) {
  return review ? <Dialog key={`${review.report.id}:${review.action}`} review={review} {...rest} /> : null
}
