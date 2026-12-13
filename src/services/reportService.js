import { supabase } from '../lib/supabase'
import { logActivity } from './adminService'
import { createNotification } from './notificationService'

export async function listReportsForField(fieldId) {
  const { data, error } = await supabase
    .from('field_reports')
    .select('*')
    .eq('field_id', fieldId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function listReportsForFarmer() {
  const { data, error } = await supabase
    .from('field_reports')
    .select('*, field:rice_fields(field_name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Condition columns only, for the AR overlay. Row level security limits which fields come back.
// shortcut: Supabase returns at most 1000 rows, so very old conditions drop off; use a database view if reports exceed that.
export async function listReportConditions() {
  const { data, error } = await supabase
    .from('field_reports')
    .select('field_id, field_condition, status, report_date, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

async function uploadReportPhoto(fieldId, file) {
  const ext = file.name.split('.').pop()
  // The storage policy only allows uploads under the field's own folder (<fieldId>/...).
  const path = `${fieldId}/reports/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('media').upload(path, file)
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export async function submitReport({ fieldId, submittedBy, summary, reportDate, fieldStatus, fieldCondition, harvestInfo, photoFile }) {
  const photoUrl = photoFile ? await uploadReportPhoto(fieldId, photoFile) : null
  const { data, error } = await supabase
    .from('field_reports')
    .insert({
      field_id: fieldId,
      submitted_by: submittedBy,
      summary,
      report_date: reportDate || null,
      field_status: fieldStatus || null,
      field_condition: fieldCondition || null,
      harvest_info: harvestInfo?.trim() || null,
      photo_url: photoUrl,
    })
    .select('*, field:rice_fields(field_name)')
    .single()
  if (error) throw error
  logActivity({ userId: submittedBy, action: 'submitted_report', resourceType: 'field_report', resourceId: data.id })
  return data
}

export async function listAllReports() {
  const { data, error } = await supabase
    .from('field_reports')
    .select('*, field:rice_fields(field_name, purok, area_hectares, crop_variety, crop_variety_other), submitter:profiles!submitted_by(full_name), reviewer:profiles!reviewed_by(full_name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

/** Validates (`status: 'reviewed'`) or rejects (`status: 'rejected'`, with a `note` for the farmer) a report. */
export async function reviewReport(reportId, reviewedBy, { status, note }) {
  const rejected = status === 'rejected'
  const { data, error } = await supabase
    .from('field_reports')
    .update({ status, reviewed_by: reviewedBy, reviewed_at: new Date().toISOString(), review_note: rejected ? note.trim() : null })
    .eq('id', reportId)
    .select('*, field:rice_fields(field_name)')
    .single()
  if (error) throw error
  const { field, ...report } = data
  // Let the farmer know. A failed notification must not undo the review.
  if (report.submitted_by) {
    const name = field?.field_name ?? 'your field'
    createNotification({
      userId: report.submitted_by,
      title: rejected ? 'Report rejected' : 'Report validated',
      message: rejected
        ? `Your monitoring report for "${name}" was rejected by LGU staff: ${report.review_note}`
        : `Your monitoring report for "${name}" was validated by LGU staff.`,
      type: rejected ? 'warning' : 'success',
      link: '/monitoring',
    }).catch(() => {})
  }
  return report
}
