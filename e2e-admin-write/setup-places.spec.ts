import { randomUUID } from 'node:crypto'
import { expect, test, type Locator } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'
import { openAdmin } from '../e2e/helpers'

// ─────────────────────────────────────────────────────────────────────
// Setting up a new community's Add places (Dec 31, boards W3 and W5): the
// places the site found for it. The finding needs Google and the AI, which
// the test server has neither of, so three are filed here with the
// finder's mark (citySetup.ts). What only a real browser and a real
// database show: they stay out of To do, each screen is an entry in the
// history, a tick outlives opening a place, and Add and Not our certifier
// do what they say. Made for the test and deleted after.
// ─────────────────────────────────────────────────────────────────────

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const run = randomUUID().slice(0, 8)
const who = `E2E Vaad ${run}`
const place = (n: string) => `E2E Found ${n} ${run}`
const base = `/${TEST_COMMUNITY}/admin`

test.beforeAll(async () => {
  const row = (name: string, ask: boolean) => ({
    community_id: TEST_COMMUNITY,
    operation: 'create',
    target_type: 'listing',
    target_id: null,
    payload: {
      category: 'restaurant',
      name,
      anchorId: 'community',
      distance: null,
      address: '1 Test St, Philadelphia, PA 19103, USA',
      phone: '',
      details: { website: `https://e2e-${run}.example/` },
      geo: { lat: 39.95, lng: -75.16 },
      source: { readBy: 'ai', from: who, note: 'x' },
      draft: { given: name, sources: {}, look: ask ? [{ key: 'address', label: 'Address', why: 'Two addresses', kind: 'doubt' }] : [] },
      setup: { from: who, list: `https://e2e-vaad-${run}.example/` },
    },
    status: 'pending',
  })
  const { error } = await db().from('submission').insert([row(place('A'), false), row(place('B'), false), row(place('C'), true)])
  if (error) throw new Error(`Could not file them: ${error.message}`)
})

test.afterAll(async () => {
  await db().from('resource').delete().eq('community_id', TEST_COMMUNITY).like('name', `E2E Found % ${run}`)
  await db().from('submission').delete().eq('community_id', TEST_COMMUNITY).like('payload->>name', `E2E Found % ${run}`)
})

const statuses = async () => {
  const { data } = await db().from('submission').select('status, name:payload->>name').eq('community_id', TEST_COMMUNITY).like('payload->>name', `E2E Found % ${run}`)
  return Object.fromEntries((data ?? []).map((r) => [(r.name as string).split(' ')[2], r.status]))
}

test('found places: not in To do, ticked in Add places, added or refused together', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openAdmin(page, base)
  await expect(page.getByRole('heading', { name: 'To do', level: 1 })).toBeVisible()
  await page.waitForLoadState('load')
  await expect(page.getByText(place('A'))).toHaveCount(0)

  await openAdmin(page, `${base}/setup/places`)
  const row = page.getByRole('region', { name: 'Found for you' }).getByRole('link')
  await expect(row).toContainText(`From ${who}`)
  await page.screenshot({ path: 'test-results/setup-places.png' })
  await row.click()
  await expect(page).toHaveURL(/\/setup\/places\/restaurant$/)
  await expect(page.getByRole('checkbox', { name: `Add ${place('A')}` })).toBeChecked()
  // One with a question isn't added unless it's ticked.
  await expect(page.getByRole('checkbox', { name: `Add ${place('C')}` })).not.toBeChecked()
  await page.screenshot({ path: 'test-results/setup-found.png' })

  // Unticked, then a place opened and Back: still unticked.
  await page.getByRole('checkbox', { name: `Add ${place('B')}` }).uncheck({ force: true })
  await page.getByRole('link', { name: place('A') }).click()
  await expect(page.getByTestId('place-frame')).toContainText(place('A'))
  await page.screenshot({ path: 'test-results/setup-place.png' })
  await page.goBack()
  await expect(page.getByRole('checkbox', { name: `Add ${place('B')}` })).not.toBeChecked()

  await page.getByRole('button', { name: 'Add 1 to the guide' }).click()
  await expect.poll(statuses).toEqual({ A: 'approved', B: 'pending', C: 'pending' })
  await expect(page.getByRole('link', { name: place('A') })).toHaveCount(0)

  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Not our certifier' }).click()
  await expect.poll(statuses).toEqual({ A: 'approved', B: 'withdrawn', C: 'withdrawn' })
})

test('Add a place opens Places’ own box, and its way back is Add places', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openAdmin(page, `${base}/setup/places`)
  await page.screenshot({ path: 'test-results/setup-places-phone.png' })
  await page.getByRole('link', { name: 'Add a place' }).click()
  await expect(page).toHaveURL(/\/places\?add=/)
  await page.getByRole('button', { name: '‹ Add places' }).click()
  await expect(page).toHaveURL(/\/setup\/places$/)
  await openAdmin(page, `${base}/setup/categories`)
  await expect(page.getByRole('switch').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/setup-categories-phone.png' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.screenshot({ path: 'test-results/setup-categories.png' })
})

test('Make your own category: Site’s screen, and Save and Back both return to set-up', async ({ page }) => {
  const visible = (l: Locator) => l.and(page.locator(':visible'))
  const label = `E2E Setup Own ${run}`
  await page.setViewportSize({ width: 1280, height: 900 })
  try {
    await openAdmin(page, `${base}/setup/categories`)
    const own = visible(page.getByRole('button', { name: 'Make your own category' }))
    await own.click()
    await expect(page).toHaveURL(/\/setup\/categories\/new$/)
    await visible(page.getByRole('button', { name: '‹ Choose your categories' })).click()
    await expect(page).toHaveURL(/\/setup\/categories$/)
    await own.click()
    // The browser's own Back, and a reload, land where they should.
    await expect(page).toHaveURL(/\/setup\/categories\/new$/)
    await page.goBack()
    await expect(own).toBeVisible()
    await page.goForward()
    await page.reload()
    await visible(page.getByLabel('Name', { exact: true })).fill(label)
    await page.screenshot({ path: 'test-results/setup-own.png' })
    await visible(page.getByRole('button', { name: 'Create category' })).click()
    await expect(page).toHaveURL(/\/setup\/categories$/)
    await expect(visible(page.getByRole('switch', { name: label }))).toBeChecked()
    await page.screenshot({ path: 'test-results/setup-categories-own.png', fullPage: true })
  } finally {
    await db().from('category').delete().eq('community_id', TEST_COMMUNITY).eq('plural_label', label)
  }
})

test('Add places says it is looking, then that it has finished', async ({ page }) => {
  // Where the finder is, as it keeps it (community_setup); it is not run here.
  const at = (step: string, finished: boolean) =>
    db().from('community_setup').upsert({
      community_id: TEST_COMMUNITY,
      finding: { step, shuls: [{ name: 'x', address: '', website: '', ended: 'drafted' }], noSite: [], lists: [], mikvahs: [], failed: [] },
      busy_until: new Date(Date.now() + 600_000).toISOString(),
      finished_at: finished ? new Date().toISOString() : null,
    }, { onConflict: 'community_id' })
  const { data: before } = await db().from('community_setup').select('*').eq('community_id', TEST_COMMUNITY).maybeSingle()
  const status = page.getByRole('status')
  await db().from('submission').insert({ community_id: TEST_COMMUNITY, operation: 'create', target_type: 'listing', target_id: null, status: 'pending', payload: { category: 'restaurant', name: place('D'), anchorId: 'community', distance: null, address: '', phone: '', details: {}, setup: { from: who } } })
  try {
    expect((await at('lists', false)).error).toBeNull()
    await page.setViewportSize({ width: 390, height: 844 })
    await openAdmin(page, base)
    await expect(page.getByRole('link', { name: /Add places Finding places in / })).toBeVisible()
    await page.screenshot({ path: 'test-results/setup-todo-looking.png' })
    await openAdmin(page, `${base}/setup/places`)
    await expect(status).toContainText('Finding places in')
    await expect(page.getByRole('region', { name: 'Found for you' })).toContainText('Looking now')
    await page.screenshot({ path: 'test-results/setup-looking.png' })
    expect((await at('done', true)).error).toBeNull()
    // The open screen asks again by itself.
    await expect(status).toContainText('Finished looking in', { timeout: 30_000 })
    await page.screenshot({ path: 'test-results/setup-finished.png' })
    await openAdmin(page, base)
    await expect(page.getByRole('link', { name: /Add places Finished looking/ })).toBeVisible()
    await page.screenshot({ path: 'test-results/setup-todo-finished.png' })
  } finally {
    if (before) await db().from('community_setup').upsert(before, { onConflict: 'community_id' })
    else await db().from('community_setup').delete().eq('community_id', TEST_COMMUNITY)
  }
})
