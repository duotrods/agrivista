import { expect, test } from '@playwright/test'
import { IDS, seed } from './support/data.js'
import { mockSupabase } from './support/mockSupabase.js'

const HERE = { latitude: 7.0731, longitude: 125.5986 }
test.use({
  permissions: ['geolocation', 'camera', 'accelerometer', 'gyroscope', 'magnetometer'],
  geolocation: HERE,
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  viewport: { width: 390, height: 844 },
})

const top0 = (ar) => ar.getByRole('list', { name: 'Selected field' })
const inDays = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA')

// One field for each overlay category, all due north of the viewer except the one underfoot.
function arData() {
  const data = seed()
  const base = data.rice_fields[0]
  const make = (id, name, status, north, extra = {}) => ({ ...base, id, field_name: name, field_status: status, latitude: HERE.latitude + north, longitude: HERE.longitude, expected_harvest: inDays(90), ...extra })
  data.rice_fields = [
    make(IDS.fieldApproved, 'Here Field', 'growing', 0, { expected_harvest: inDays(5), soil_type: 'clay', planting_date: inDays(17) }),
    make('f-fallow', 'Fallow Field', 'fallow', 0.002),
    make('f-new', 'New Field', 'planted', 0.004),
    make('f-grow', 'Growing Field', 'growing', 0.006),
    make('f-far', 'Far Field', 'planted', 0.5),
    // About 33 m north, with a drawn boundary roughly 11 m square.
    make('f-bound', 'Boundary Field', 'planted', 0.0003, {
      area_hectares: 0.14,
      polygon_coords: [[0.00025, -0.00005], [0.00025, 0.00005], [0.00035, 0.00005], [0.00035, -0.00005]].map(([n, e]) => ({ lat: HERE.latitude + n, lng: HERE.longitude + e })),
    }),
  ]
  return data
}

// Phone upright, tipped slightly towards the ground (beta 80).
const face = (page, heading) => page.evaluate((h) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: (360 - h) % 360, beta: 80, absolute: true })), heading)

test('AR shows each field with its own status badge, and the estimate for harvest-ready fields', async ({ page }) => {
  await mockSupabase(page, { as: 'farmer', overrides: arData() })
  await page.goto('/')
  await page.getByRole('button', { name: /AR/ }).click()
  const ar = page.getByRole('dialog', { name: 'Augmented reality field view' })
  const info = ar.getByRole('region', { name: 'Field information' })

  // Newer browsers ask for compass access first.
  await ar.getByRole('button', { name: 'Enable Compass' }).click()

  // Standing on a field shows its information even before the compass answers.
  await expect(info.getByRole('heading', { name: 'Here Field' })).toBeVisible()
  await info.getByRole('button', { name: 'Show details' }).click()
  for (const text of ['Ready for harvest', 'Growing', 'Healthy', 'clay', 'You are here']) {
    await expect(info.getByText(text).first()).toBeVisible()
  }
  await expect(info.getByText(/\(in 5 days\)/)).toBeVisible()
  // A planting date still ahead is not worded in the past tense.
  await expect(info.getByText('Date to be planted', { exact: true })).toBeVisible()
  await expect(top0(ar).getByText(/Date to be planted: /)).toBeVisible()
  // The status badge uses the status colour (Growing = blue); Ready for harvest has its own.
  await expect(info.getByText('Growing', { exact: true }).first()).toHaveCSS('background-color', 'rgb(37, 99, 235)')
  await expect(info.getByText('Ready for harvest', { exact: true })).toHaveCSS('background-color', 'rgb(124, 58, 237)')
  // The top row describes the one selected field in words, not counts of nearby fields.
  const top = ar.getByRole('list', { name: 'Selected field' })
  for (const text of ['Field status: Growing', 'Field condition: Healthy', /Ready for harvest: est\. .* \(in 5 days\)/]) await expect(top.getByText(text)).toBeVisible()
  await expect(top.getByText(/: \d+$/)).toHaveCount(0)
  await expect(info.getByText('Field status', { exact: true })).toBeVisible()
  expect(await ar.locator('video').evaluate((v) => v.srcObject?.active)).toBe(true)

  // Facing north brings up the others; the field 55 km away stays out.
  await face(page, 0)
  await expect(ar.getByRole('button', { name: /Fallow Field/ })).toBeVisible()
  await expect(ar.getByRole('button', { name: /Growing Field/ })).toBeVisible()
  await expect(ar.getByRole('button', { name: /Far Field/ })).toHaveCount(0)
  // The field with a boundary is outlined on the ground and labelled with its area, not pinned.
  await info.getByRole('button', { name: 'Hide details' }).click()
  const outline = ar.locator('polygon[data-field="f-bound"]')
  await expect(outline).toHaveCount(1)
  const label = ar.getByRole('button', { name: /0\.14 hectares/ })
  await expect(label).toBeInViewport({ ratio: 1 })
  await expect(ar.getByRole('button', { name: /Boundary Field.*Planted/ })).toHaveCount(0)
  const shape = await outline.boundingBox()
  const card = await info.boundingBox()
  expect(shape.x).toBeGreaterThan(0)
  expect(shape.x + shape.width).toBeLessThan(390)
  expect(shape.y).toBeGreaterThan(300) // below the horizon, which sits near y = 305 at this tilt
  expect(shape.y + shape.height, 'the compact card must not cover the outline').toBeLessThan(card.y)
  // The outline takes the colour of the field's field status (Planted = yellow).
  await expect(outline).toHaveAttribute('stroke', '#FACC15')
  await page.screenshot({ path: process.env.AR_SHOT || 'e2e/.results/ar-outline.png' })
  await label.click()
  await expect(info.getByRole('heading', { name: 'Boundary Field' })).toBeVisible()

  await ar.getByRole('button', { name: /New Field/ }).click()
  await expect(info.getByRole('heading', { name: 'New Field' })).toBeVisible()
  await expect(info.getByText(/Field condition: Not reported/)).toBeVisible()

  // Facing south hides everything but the field underfoot.
  await face(page, 180)
  await expect(ar.getByRole('button', { name: /Fallow Field/ })).toHaveCount(0)
  await expect(outline).toHaveCount(0)

  await info.getByRole('button', { name: 'Open field' }).click()
  await expect(page).toHaveURL(/\/fields\/f-new$/)
  await expect(ar).toHaveCount(0)
})

test('AR still shows the field underfoot when compass access is refused', async ({ page, context }) => {
  await context.clearPermissions()
  await context.grantPermissions(['geolocation', 'camera'])
  await page.addInitScript(() => { DeviceOrientationEvent.requestPermission = async () => 'denied' })
  await mockSupabase(page, { as: 'farmer', overrides: arData() })
  await page.goto('/')
  await page.getByRole('button', { name: /AR/ }).click()
  const ar = page.getByRole('dialog', { name: 'Augmented reality field view' })
  await ar.getByRole('button', { name: 'Enable Compass' }).click()
  await expect(ar.getByText('Compass access was denied.')).toBeVisible()
  await expect(ar.getByRole('region', { name: 'Field information' }).getByRole('heading', { name: 'Here Field' })).toBeVisible()
})

test('AR text stays white in the night theme', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('agrivista.appearance', JSON.stringify({ theme: 'dark' })))
  await mockSupabase(page, { as: 'farmer', overrides: arData() })
  await page.goto('/')
  await page.getByRole('button', { name: /AR/ }).click()
  const ar = page.getByRole('dialog', { name: 'Augmented reality field view' })
  await ar.getByRole('button', { name: 'Enable Compass' }).click()
  const info = ar.getByRole('region', { name: 'Field information' })
  await info.getByRole('button', { name: 'Show details' }).click()
  const color = (locator) => locator.evaluate((el) => getComputedStyle(el).color)
  expect(await color(info.getByRole('heading', { name: 'Here Field' }))).toBe('rgb(255, 255, 255)')
  expect(await color(info.getByText('Soil type'))).not.toBe('rgb(24, 33, 28)')
  expect(await color(info.getByRole('button', { name: 'Open field' }))).toBe('rgb(255, 255, 255)')
  expect(await color(info.getByText('Field condition', { exact: true }))).not.toBe('rgb(24, 33, 28)')
})
