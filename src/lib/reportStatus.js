// How each monitoring report status is shown. `forFarmer` is the wording farmers see.
export const REPORT_STATUS = {
  submitted: { label: 'submitted', forFarmer: 'awaiting review', tone: 'tone-amber' },
  reviewed: { label: 'validated', forFarmer: 'validated', tone: 'tone-green' },
  rejected: { label: 'rejected', forFarmer: 'rejected', tone: 'tone-red' },
}

export const reportStatus = (report) => REPORT_STATUS[report.status] ?? REPORT_STATUS.submitted
