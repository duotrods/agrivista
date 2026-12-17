import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { IDS, seed } from './support/data.js'
import { pick } from './support/helpers.js'
import { mockSupabase } from './support/mockSupabase.js'

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

async function downloadFrom(page, menuItem) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: menuItem }).click()])
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) }
}

test.describe('LGU staff', () => {
  let backend
  test.beforeEach(async ({ page }) => {
    const data = seed()
    data.field_reports[0].photo_url = PIXEL
    backend = await mockSupabase(page, { as: 'lgu', overrides: data })
  })

  test('dashboard shows eight cards, this month by default, and a short reports list without photos', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.stat-card')).toHaveCount(8)
    for (const title of ['Hybrid vs Inbred', 'Crop variety', 'Area by purok', 'Harvest projections', 'Irrigation type', 'Soil type']) await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    await expect(page.locator('.stat-card', { hasText: 'Total rice fields' }).locator('.stat-value')).toHaveText('02')
    await expect(page.locator('.stat-card', { hasText: 'Pending verification' }).locator('.stat-value')).toHaveText('01')
    await expect(page.getByRole('combobox', { name: 'Filter by year' })).toContainText(String(new Date().getFullYear()))
    const reports = page.locator('section', { hasText: 'Recent monitoring reports' })
    await expect(reports.getByText('Palayan sa Taas')).toBeVisible()
    await expect(reports.locator('img')).toHaveCount(0)
    await expect(reports.locator('li')).toHaveCount(1)
    await expect(page.locator('.apexcharts-canvas').first()).toBeVisible()
  })

  test('dashboard filter can clear to all data', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Clear' }).click()
    await expect(page.getByRole('combobox', { name: 'Filter by month' })).toContainText('All months')
    await expect(page.getByRole('button', { name: 'Clear' })).toHaveCount(0)
  })

  test('dashboard exports download a real PDF and a real Word file', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.stat-card')).toHaveCount(8)
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(page.getByRole('menuitem')).toHaveCount(2)
    const pdf = await downloadFrom(page, /PDF/)
    expect(pdf.name).toMatch(/^agrivista-dashboard-\d{4}-\d{2}-\d{2}\.pdf$/)
    expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-')
    await page.getByRole('button', { name: 'Export' }).click()
    const word = await downloadFrom(page, /Word/)
    expect(word.name).toMatch(/\.docx$/)
    expect(word.bytes.subarray(0, 2).toString()).toBe('PK')
  })

  test('Verify Fields lists requests by status and opens a request for review', async ({ page }) => {
    await page.goto('/lgu/verify')
    await expect(page.getByRole('tab', { name: 'Pending (1)' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Approved (1)' })).toBeVisible()
    await expect(page.getByText('Test Field')).toBeVisible()
    await page.getByRole('link', { name: 'Review' }).click()
    await expect(page).toHaveURL(new RegExp(`/lgu/fields/${IDS.fieldPending}`))
    await expect(page.getByRole('button', { name: 'Approve for Community' })).toBeVisible()
  })

  test('approving a pending field verifies it and notifies the farmer', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    await page.getByRole('button', { name: 'Approve for Community' }).click()
    const dialog = page.getByRole('dialog', { name: 'Approve this field?' })
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    expect(backend.writes.filter((w) => w.table === 'rice_fields')).toHaveLength(0)
    await page.getByRole('button', { name: 'Approve for Community' }).click()
    await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'rice_fields')?.body).toEqual({ is_verified: true })
    const note = await expect.poll(() => backend.writes.find((w) => w.method === 'POST' && w.table === 'notifications')?.body).toMatchObject({ user_id: IDS.farmer, title: 'Field approved', type: 'success' })
    expect(note).toBeUndefined()
    await expect(page.getByText(/approved and included in Community/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Approve for Community' })).toHaveCount(0)
  })

  test('rejecting or requesting correction needs a note, which is sent to the farmer', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    const reject = page.getByRole('button', { name: 'Reject', exact: true })
    const correct = page.getByRole('button', { name: 'Request Correction' })
    await expect(reject).toBeDisabled()
    await expect(correct).toBeDisabled()
    await page.getByLabel('Note to farmer').fill('Area looks too large, please check')
    await expect(reject).toBeEnabled()
    await correct.click()
    await page.getByRole('dialog', { name: 'Request a correction?' }).getByRole('button', { name: 'Send request' }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'rice_fields')?.body).toEqual({ review_status: 'needs_correction', review_note: 'Area looks too large, please check' })
    await expect.poll(() => backend.writes.find((w) => w.table === 'notifications' && w.body.title === 'Field needs correction')?.body.message).toContain('Area looks too large')
    await expect(page.getByText('Your note to the farmer: Area looks too large, please check')).toBeVisible()
  })

  test('rejecting a field records the rejection and tells the farmer why', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    await page.getByLabel('Note to farmer').fill('Duplicate of another field')
    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    await page.getByRole('dialog', { name: 'Reject this field?' }).getByRole('button', { name: 'Reject' }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'rice_fields')?.body.review_status).toBe('rejected')
    await expect.poll(() => backend.writes.find((w) => w.table === 'notifications' && w.body.title === 'Field rejected')?.body.type).toBe('warning')
  })

  test('LGU staff upload field photos, but cannot add notes', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldApproved}`)
    await expect(page.getByRole('heading', { name: 'Photos, 360° & Video' })).toBeVisible()
    await page.locator('label', { hasText: 'Upload Photo' }).locator('input[type=file]').setInputFiles({ name: 'field.png', mimeType: 'image/png', buffer: Buffer.from(PIXEL.split(',')[1], 'base64') })
    await expect.poll(() => backend.writes.find((w) => w.table === 'field_media')?.body).toMatchObject({ field_id: IDS.fieldApproved, media_type: 'photo', uploaded_by: IDS.lgu })
    await expect(page.getByPlaceholder('Add a note or remark...')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add Note' })).toHaveCount(0)
    // Report photos are visible inline, not as a link.
    const reports = page.locator('section', { hasText: 'Monitoring Reports' })
    await expect(reports.getByAltText('Report photo')).toBeVisible()
    await expect(reports.getByText('View photo')).toHaveCount(0)
  })

  test('a field with no coordinates cannot be approved until staff add them', async ({ page }) => {
    const data = seed()
    Object.assign(data.rice_fields.find((f) => f.id === IDS.fieldPending), { latitude: null, longitude: null })
    backend = await mockSupabase(page, { as: 'lgu', overrides: data })
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    await expect(page.getByRole('button', { name: 'Approve for Community' })).toBeDisabled()
    await expect(page.getByText("Add the field's coordinates before approving it.")).toBeVisible()
    await expect(page.getByRole('button', { name: /pin/i })).toHaveCount(0)

    await page.getByRole('button', { name: 'Add coordinates' }).click()
    await page.getByLabel('Type the coordinates').fill('7.0, 125.0\n7.0, 125.002\n7.002, 125.002\n7.002, 125.0')
    await page.getByRole('button', { name: 'Add These Points' }).click()
    await page.getByRole('button', { name: 'Save Boundary' }).click()
    await page.getByRole('dialog', { name: 'Save this boundary?' }).getByRole('button', { name: 'Save' }).click()
    // The location is worked out from the corners.
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'rice_fields')?.body).toMatchObject({ latitude: 7.001, longitude: 125.001 })
    await expect(page.getByRole('button', { name: 'Approve for Community' })).toBeEnabled()
  })

  test('staff can draw a boundary by typing coordinates', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    await page.getByRole('button', { name: 'Add coordinates' }).click()
    const box = page.getByLabel('Type the coordinates')
    await box.fill('7.0731, 125.5986\n7.0731 125.5992\nnot a number')
    await page.getByRole('button', { name: 'Add These Points' }).click()
    await expect(page.getByText('Line 3 is not a valid')).toBeVisible()
    await box.fill('7.0731, 125.5986\n7.0731, 125.5992\n7.0726, 125.5992\n7.0726, 125.5986')
    await page.getByRole('button', { name: 'Add These Points' }).click()
    await expect(page.getByRole('button', { name: /Add Point \(GPS\) — 4 so far/ })).toBeVisible()
    await page.getByRole('button', { name: 'Save Boundary' }).click()
    await page.getByRole('dialog', { name: 'Save this boundary?' }).getByRole('button', { name: 'Cancel' }).click()
    expect(backend.writes.filter((w) => w.table === 'rice_fields')).toHaveLength(0)
    await page.getByRole('button', { name: 'Save Boundary' }).click()
    await page.getByRole('dialog', { name: 'Save this boundary?' }).getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'rice_fields')?.body.polygon_coords).toEqual([
      { lat: 7.0731, lng: 125.5986 }, { lat: 7.0731, lng: 125.5992 }, { lat: 7.0726, lng: 125.5992 }, { lat: 7.0726, lng: 125.5986 },
    ])
  })

  test('Back returns to the page the field was opened from', async ({ page }) => {
    await page.goto('/lgu/verify')
    await page.getByRole('link', { name: 'Review' }).click()
    await page.getByRole('link', { name: '← Back' }).click()
    await expect(page).toHaveURL(/\/lgu\/verify$/)
  })

  test('validating a monitoring report marks it reviewed and notifies the farmer', async ({ page }) => {
    await page.goto('/lgu/reports')
    await page.getByRole('button', { name: 'Validate' }).click()
    const dialog = page.getByRole('dialog', { name: 'Validate this report?' })
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    expect(backend.writes.filter((w) => w.table === 'field_reports')).toHaveLength(0)
    await page.getByRole('button', { name: 'Validate' }).click()
    await dialog.getByRole('button', { name: 'Validate' }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'field_reports')?.body.status).toBe('reviewed')
    await expect.poll(() => backend.writes.find((w) => w.table === 'notifications' && w.body.title === 'Report validated')?.body.user_id).toBe(IDS.farmer)
    await expect(page.getByRole('button', { name: 'Validate' })).toHaveCount(0)
  })

  test('staff can search monitoring reports', async ({ page }) => {
    await page.goto('/lgu/reports')
    await page.getByLabel('Search reports').fill('fe farmer')
    await expect(page.locator('.dash-list > li').first()).toBeVisible()
    await page.getByLabel('Search reports').fill('zzz')
    await expect(page.getByText('No reports match your search.')).toBeVisible()
  })

  test('a rejected field has no pin on the map', async ({ page }) => {
    const data = seed()
    data.rice_fields = [{ ...data.rice_fields.find((f) => f.id === IDS.fieldPending), review_status: 'rejected', is_verified: false }]
    backend = await mockSupabase(page, { as: 'lgu', overrides: data })
    await page.goto(`/lgu/fields/${IDS.fieldPending}`)
    await expect(page.locator('.leaflet-container')).toBeVisible()
    await expect(page.locator('.field-pin')).toHaveCount(0)
  })

  test('clicking a monitoring report card opens its details in a popup, with no link to the field', async ({ page }) => {
    await page.goto('/lgu/reports')
    const card = page.locator('.dash-list > li').first()
    await expect(card.getByRole('link')).toHaveCount(0)
    // Click an empty part of the card, not the title.
    await card.click({ position: { x: 300, y: 20 } })
    const popup = page.getByRole('dialog', { name: 'Palayan sa Taas' })
    await expect(popup).toBeVisible()
    for (const text of ['Waiting for LGU validation', 'Fe Farmer', 'Purok Malinawon', 'Planted', 'Healthy', 'Growing well, no pests seen']) {
      await expect(popup.getByText(text, { exact: true })).toBeVisible()
    }
    await expect(popup.getByAltText('Report photo')).toBeVisible()
    await popup.getByRole('button', { name: 'Validate' }).click()
    const confirm = page.getByRole('dialog', { name: 'Validate this report?' })
    // Escape closes only the confirmation, not the report popup behind it.
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    await expect(popup).toBeVisible()
    await popup.getByRole('button', { name: 'Validate' }).click()
    await confirm.getByRole('button', { name: 'Validate' }).click()
    await expect(popup.getByText(/^Validated by Liza LGU on /)).toBeVisible()
    await expect(popup.getByRole('button', { name: 'Validate' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(page).toHaveURL(/\/lgu\/reports$/)
  })

  test('rejecting a monitoring report needs a reason, which is saved and sent to the farmer', async ({ page }) => {
    await page.goto('/lgu/reports')
    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Reject this report?' })
    const confirm = dialog.getByRole('button', { name: 'Reject', exact: true })
    await expect(confirm).toBeDisabled()
    await dialog.getByLabel('Reason for rejecting').fill('   ')
    await expect(confirm).toBeDisabled()
    await dialog.getByLabel('Reason for rejecting').fill('The photo is of another field')
    await confirm.click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'field_reports')?.body)
      .toMatchObject({ status: 'rejected', review_note: 'The photo is of another field' })
    await expect.poll(() => backend.writes.find((w) => w.table === 'notifications' && w.body.title === 'Report rejected')?.body)
      .toMatchObject({ user_id: IDS.farmer, type: 'warning' })
    const card = page.locator('.dash-list > li').first()
    await expect(card.getByText('rejected', { exact: true })).toBeVisible()
    await expect(card.getByText('Rejected: The photo is of another field')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Validate' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Reject', exact: true })).toHaveCount(0)
  })

  test('the report popup can reject too, and a cancelled rejection saves nothing', async ({ page }) => {
    await page.goto('/lgu/reports')
    await page.locator('.dash-list > li').first().click({ position: { x: 300, y: 20 } })
    const popup = page.getByRole('dialog', { name: 'Palayan sa Taas' })
    await popup.getByRole('button', { name: 'Reject' }).click()
    const dialog = page.getByRole('dialog', { name: 'Reject this report?' })
    await dialog.getByLabel('Reason for rejecting').fill('Not accurate')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    expect(backend.writes.filter((w) => w.table === 'field_reports')).toHaveLength(0)
    await popup.getByRole('button', { name: 'Reject' }).click()
    await expect(dialog.getByLabel('Reason for rejecting')).toHaveValue('')
    await dialog.getByLabel('Reason for rejecting').fill('Not accurate')
    await dialog.getByRole('button', { name: 'Reject', exact: true }).click()
    await expect(popup.getByText(/^Rejected by Liza LGU on /)).toBeVisible()
    await expect(popup.getByText('Reason: Not accurate')).toBeVisible()
    await expect(popup.getByRole('button', { name: 'Validate' })).toHaveCount(0)
  })

  test('validating from a field page also asks first', async ({ page }) => {
    await page.goto(`/lgu/fields/${IDS.fieldApproved}`)
    await page.getByRole('button', { name: 'Validate' }).click()
    await page.getByRole('dialog', { name: 'Validate this report?' }).getByRole('button', { name: 'Validate' }).click()
    await expect.poll(() => backend.writes.find((w) => w.method === 'PATCH' && w.table === 'field_reports')?.body.status).toBe('reviewed')
    await expect(page.getByRole('button', { name: 'Validate' })).toHaveCount(0)
  })

  test('Rice Fields switches between list, grid and table and remembers the choice', async ({ page }) => {
    await page.goto('/lgu/fields')
    await expect(page.getByText('Test Field')).toBeVisible()
    await page.getByRole('button', { name: 'Table', exact: true }).click()
    await expect(page.locator('tbody tr')).toHaveCount(2)
    await page.getByRole('button', { name: 'Grid', exact: true }).click()
    await expect(page.locator('ul.grid > li')).toHaveCount(2)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Grid', exact: true })).toHaveAttribute('aria-pressed', 'true')
  })

  for (const view of ['List', 'Grid', 'Table']) {
    test(`a Rice Fields ${view.toLowerCase()} entry opens the map first, then the details from the map popup`, async ({ page }) => {
      await page.goto('/lgu/fields')
      await page.getByRole('button', { name: view, exact: true }).click()
      // Click the entry itself (farmer name), not the field-name link.
      const entry = page.locator(view === 'Table' ? 'tbody tr' : '.page-container ul > li', { hasText: 'Test Field' })
      await entry.click({ position: { x: 30, y: (await entry.boundingBox()).height - 12 } })
      await expect(page).toHaveURL(new RegExp(`/lgu/fields/${IDS.fieldPending}`))
      await expect(page.locator('.leaflet-container')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Submitted Field Information' })).toHaveCount(0)
      // The popup is already open, with its button on screen.
      const open = page.locator('.leaflet-popup').getByRole('link', { name: 'View details' })
      await expect(open).toBeInViewport({ ratio: 1 })
      await open.click()
      await expect(page.getByRole('heading', { name: 'Submitted Field Information' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Monitoring Reports' })).toBeVisible()
      await expect(page.locator('.leaflet-container')).toHaveCount(1)
      // On the details page the popup no longer links to itself.
      await page.locator('.field-pin').click()
      await expect(page.locator('.leaflet-popup')).toBeVisible()
      await expect(page.getByRole('link', { name: 'View details' })).toHaveCount(0)
      // The browser's Back button returns to the map, and so does the page's Back link, after a reload too.
      await page.goBack()
      await expect(page.getByRole('heading', { name: 'Submitted Field Information' })).toHaveCount(0)
      await expect(open).toBeVisible()
      await open.click()
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Submitted Field Information' })).toBeVisible()
      // Back goes to the map, then to the list.
      await page.getByRole('link', { name: /Back/ }).click()
      await expect(page.getByRole('heading', { name: 'Submitted Field Information' })).toHaveCount(0)
      await page.getByRole('link', { name: /Back/ }).click()
      await expect(page).toHaveURL(/\/lgu\/fields$/)
    })
  }

  test('Crop Monitoring shows the five stage cards', async ({ page }) => {
    await page.goto('/lgu/crop-monitoring')
    await expect(page.locator('.stat-card')).toHaveCount(5)
    await expect(page.locator('.stat-card', { hasText: 'Planted' }).locator('.stat-value')).toHaveText('01')
    await expect(page.locator('.stat-card', { hasText: 'Fallow' }).locator('.stat-value')).toHaveText('01')
  })

  test('Agricultural reports follow the filters and export PDF, Word and CSV', async ({ page }) => {
    await page.goto('/lgu/agricultural-reports')
    await expect(page.locator('.stat-card', { hasText: 'Rice fields' }).first().locator('.stat-value')).toHaveText('02')
    await pick(page, 'Filter by purok', 'Purok Anahaw')
    await expect(page.locator('.stat-card', { hasText: 'Rice fields' }).first().locator('.stat-value')).toHaveText('00')
    await pick(page, 'Filter by purok', 'Purok Malinawon')
    await expect(page.locator('.stat-card', { hasText: 'Rice fields' }).first().locator('.stat-value')).toHaveText('02')

    await page.getByRole('button', { name: 'Export' }).click()
    await expect(page.getByRole('menuitem')).toHaveCount(3)
    const pdf = await downloadFrom(page, /PDF/)
    expect(pdf.name).toMatch(/^agrivista-agricultural-report-.*\.pdf$/)
    expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-')
    await page.getByRole('button', { name: 'Export' }).click()
    const word = await downloadFrom(page, /Word/)
    expect(word.name).toMatch(/\.docx$/)
    expect(word.bytes.subarray(0, 2).toString()).toBe('PK')
    await page.getByRole('button', { name: 'Export' }).click()
    const csv = await downloadFrom(page, /CSV/)
    expect(csv.name).toMatch(/\.csv$/)
    expect(csv.bytes.toString()).toContain('Purok Malinawon')
    // The download also lists every field, paper-registry style, and breaks fields down by seed type and variety.
    const text = csv.bytes.toString()
    for (const part of ['Field registry', 'No.,Owner name,Maintainer,Purok,Area (ha),Hybrid,Inbred', 'Seed type (Hybrid / Inbred)', 'Crop variety', 'Fe Farmer']) expect(text).toContain(part)
  })

  test('sidebar groups the pages and includes Settings', async ({ page }) => {
    await page.goto('/')
    const sidebar = page.locator('.sidebar')
    for (const heading of ['General', 'Management', 'Monitoring', 'System']) await expect(sidebar.getByText(heading, { exact: true })).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Settings' })).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Announcements' })).toBeVisible()
  })
})
