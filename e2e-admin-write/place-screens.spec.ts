import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// ─────────────────────────────────────────────────────────────────────────────
// The screens inside a place are entries in the browser's history, each with
// its own address, so Back, Forward and a reload land on each (AGENTS.md: "A
// screen of its own is an entry in the browser's history"; the user, Nov 9:
// "I feel like that issue keeps happening in other contexts"). Before, these
// were entries pushed behind Next's router with nothing in the address
// (useHistoryDepth): a reload went back to the place, Forward onto a closed
// row did nothing, and Back from another tab changed the address and drew
// nothing.
//
// One walk per kind of place: a listing in Places, an eruv in Places, a new
// place and a change in To do. Each opens its steps, then goes Back over
// them, Forward again, reloads, leaves for another tab and comes Back, and
// closes them on the screen. Only a real browser shows how Next's router
// and the browser order things; jsdom doesn't.
//
// The listing and the eruv are made here in a hidden category / as a row of
// their own, deleted after. The To do suggestions are pending only, in the
// test project's Shuls category (To do reads the site's categories, which a
// hidden one isn't among); nothing is approved, so no page shows them.
// ─────────────────────────────────────────────────────────────────────────────

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const run = randomUUID().slice(0, 8)
const categoryId = `e2e-screens-${run}`
const name = `E2E Screens ${run}`
const newName = `${name} New`
// An eruv is a listing in the seed's Eruv page (Nov 30, tracker 110).
const eruvId = randomUUID()
const eruvName = `E2E Screens Eruv ${run}`
const minyanim = [{ id: 'm1', tefillah: 'shacharis', days: ['mon', 'tue'], time: '7:00am' }]
const submissions: string[] = []
let placeId = ''

test.beforeAll(async () => {
  const s = db()
  const category = await s.from('category').insert({
    id: categoryId,
    community_id: TEST_COMMUNITY,
    label: categoryId,
    plural_label: categoryId,
    fields: [{ key: 'minyanim', type: 'minyanim', label: 'Minyanim', renderAs: 'row' }],
    kind: 'listing',
    active: false,
  })
  if (category.error) throw new Error(`Could not seed the category: ${category.error.message}`)
  const place = await s
    .from('resource')
    .insert({ community_id: TEST_COMMUNITY, category: categoryId, name, anchor_id: 'community', address: '1 Test St, Philadelphia, PA', details: { minyanim }, status: 'approved' })
    .select('id')
    .single()
  if (place.error) throw new Error(`Could not seed the listing: ${place.error.message}`)
  placeId = place.data.id
  const eruv = await s.from('resource').insert({ community_id: TEST_COMMUNITY, id: eruvId, category: 'eruv-information', name: eruvName, details: { eruvStatus: { page: 'https://e2e.example/eruv-status' } }, status: 'approved' })
  if (eruv.error) throw new Error(`Could not seed the eruv: ${eruv.error.message}`)
  const pending = { community_id: TEST_COMMUNITY, target_type: 'listing', note: null, status: 'pending', submitted_by: { name: 'e2e-admin-write suite' } }
  const sent = await s
    .from('submission')
    .insert([
      { ...pending, operation: 'create', target_id: null, payload: { category: 'synagogue', name: newName, anchorId: 'community', distance: null, address: '2 Test St, Philadelphia, PA', phone: '', details: { minyanim }, geo: { lat: 39.95, lng: -75.16 } } },
      { ...pending, operation: 'update', target_id: place.data.id, payload: { category: 'synagogue', name, anchorId: 'community', address: '1 Test St, Philadelphia, PA', details: { minyanim: [{ ...minyanim[0], time: '7:15am' }] } } },
    ])
    .select('id')
  if (sent.error) throw new Error(`Could not seed the suggestions: ${sent.error.message}`)
  submissions.push(...sent.data.map((x) => x.id))
})

test.afterAll(async () => {
  const s = db()
  if (submissions.length) await s.from('submission').delete().in('id', submissions)
  await s.from('resource').delete().eq('community_id', TEST_COMMUNITY).eq('category', categoryId)
  await s.from('category').delete().eq('community_id', TEST_COMMUNITY).eq('id', categoryId)
  await s.from('resource').delete().eq('id', eruvId)
})

type Screen = { shows: Locator; open?: () => Promise<void>; close?: () => Promise<void> }

const address = (page: Page) => {
  const u = new URL(page.url())
  return u.pathname + u.search
}

/** Opens each screen after the first in turn, then walks the history over
 *  them every way an admin can. `screens[0]` is the place itself. */
async function walk(page: Page, screens: Screen[]) {
  const at: string[] = []
  // A reload loads the whole list again (Places, To do) before the place
  // and its steps can open.
  const only = async (i: number, how: string, timeout = 5_000) => {
    await expect(screens[i].shows, `${how}: screen ${i} isn’t showing`).toBeVisible({ timeout })
    for (const [j, s] of screens.entries()) if (j !== i) await expect(s.shows, `${how}: screen ${j} shows with ${i}`).not.toBeVisible()
    await expect.poll(() => address(page), { message: `${how}: the address for screen ${i}` }).toBe(at[i])
  }
  await expect(screens[0].shows).toBeVisible()
  await expect(page).toHaveURL(/[?&](place|open)=/)
  at.push(address(page))
  for (let i = 1; i < screens.length; i++) {
    await screens[i].open!()
    await expect(screens[i].shows).toBeVisible()
    // The screen shows at once; the address follows once the router lands.
    await expect.poll(() => address(page), { message: `screen ${i} has no address of its own` }).not.toBe(at[i - 1])
    at.push(address(page))
  }
  const last = screens.length - 1

  for (let i = last - 1; i >= 0; i--) {
    await page.goBack()
    await only(i, 'Back')
  }
  for (let i = 1; i <= last; i++) {
    await page.goForward()
    await only(i, 'Forward')
  }
  await page.reload()
  await only(last, 'a reload')

  // Another tab, then Back to it: after a reload, entries written behind the
  // router's back changed the address here and drew nothing.
  await page.locator('nav a:visible', { hasText: /^Reports/ }).first().click()
  await expect.poll(() => address(page)).not.toContain('/admin?')
  await expect.poll(() => address(page)).not.toContain('place=')
  await page.goBack()
  await only(last, 'Back from another tab')

  // Closed on the screen: back over its entry, never out of the place.
  for (let i = last; i >= 1; i--) {
    await screens[i].close!()
    await only(i - 1, 'closed on the screen')
  }
}

const visible = (page: Page, l: Locator) => l.and(page.locator(':visible'))

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('a listing in Places: a box, then a minyan in it', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places`)
  await page.getByLabel('Find a place by name').fill(name)
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click()
  const back = () => visible(page, page.getByRole('button', { name: '‹ Back' })).first().click()
  await walk(page, [
    { shows: page.getByRole('button', { name: /^Usual weekday times.*7:00 AM/ }) },
    { shows: page.getByRole('button', { name: 'Add a minyan' }), open: () => page.getByRole('button', { name: /^Usual weekday times.*7:00 AM/ }).click(), close: back },
    { shows: page.getByRole('button', { name: 'Remove this minyan' }), open: () => page.getByRole('button', { name: /^7:00 AM/ }).click(), close: back },
  ])
  // Still on the place: its own Back is what leaves it.
  await expect(page).toHaveURL(new RegExp(`/${TEST_COMMUNITY}/admin/places\\?place=[^&]+$`))
})

test('an eruv in Places: a row', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places`)
  await page.getByLabel('Find a place by name').fill(eruvName)
  await page.getByRole('button', { name: `Open ${eruvName}`, exact: true }).click()
  await walk(page, [
    { shows: page.getByTestId('editor-row-field:eruvStatus') },
    { shows: page.getByTestId('editor-open-field:eruvStatus'), open: () => page.getByTestId('editor-row-field:eruvStatus').click(), close: () => page.getByRole('button', { name: 'Done', exact: true }).click() },
  ])
  await expect(page).toHaveURL(new RegExp(`\\?place=${eruvId}$`))
})

test('a new place in To do: a box, then a minyan in it', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin`)
  await page.getByRole('button', { name: `Open ${newName}`, exact: true }).click()
  const done = () => page.getByRole('button', { name: 'Done', exact: true }).click()
  await walk(page, [
    { shows: page.getByRole('button', { name: /^Usual weekday times.*7:00 AM/ }) },
    { shows: page.getByRole('button', { name: 'Add a minyan' }), open: () => page.getByRole('button', { name: /^Usual weekday times.*7:00 AM/ }).click(), close: done },
    { shows: page.getByRole('button', { name: 'Remove this minyan' }), open: () => page.getByRole('button', { name: /^7:00 AM/ }).click(), close: done },
  ])
  await expect(page).toHaveURL(new RegExp(`/${TEST_COMMUNITY}/admin\\?open=[^&]+$`))
})

test('a change in To do: a minyan in the box it changes', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin`)
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click()
  await walk(page, [
    { shows: page.getByRole('button', { name: 'Change to 7:15 AM' }) },
    { shows: page.getByRole('button', { name: 'Remove this minyan' }), open: () => page.getByRole('button', { name: /^7:00 AM 7:15 AM/ }).click(), close: () => page.getByRole('button', { name: 'Done', exact: true }).click() },
  ])
  await expect(page).toHaveURL(new RegExp(`/${TEST_COMMUNITY}/admin\\?open=[^&]+$`))
})

// One change screen (the admin review, Nov 18): what Read now finds on a
// saved place opens To do's change screen, with To do's answers, not a
// screen of its own ("Edit, then update", "Leave it") answering the same
// change another way. Opened here by its address, as a reload of it would:
// a Read now needs a watched source the test project hasn't got.
test('a change found on a place in Places: To do’s screen, a minyan in it', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places?place=${placeId}&found=${submissions[1]}`)
  const decide = page.getByRole('group', { name: 'Decide' })
  await expect(decide.getByRole('button', { name: 'Change to 7:15 AM' })).toBeVisible()
  await expect(decide.getByRole('button')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Edit, then update' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Leave it' })).toHaveCount(0)
  await expect(page.getByText('1 of 1')).toHaveCount(0)
  await walk(page, [
    { shows: page.getByRole('button', { name: 'Change to 7:15 AM' }) },
    { shows: page.getByRole('button', { name: 'Remove this minyan' }), open: () => page.getByRole('button', { name: /^7:00 AM 7:15 AM/ }).click(), close: () => page.getByRole('button', { name: 'Done', exact: true }).click() },
  ])
  // Closed: back on the place, the change still waiting (nothing answered).
  await visible(page, page.getByRole('button', { name: 'Close' })).first().click()
  await expect(page.getByRole('button', { name: /^Usual weekday times.*7:00 AM/ })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`\\?place=${placeId}$`))
  const { data } = await db().from('submission').select('status').eq('id', submissions[1]).single()
  expect(data?.status).toBe('pending')
})

// Add a place's form after Find, and a row of it (Nov 18: both were only
// state, so Back left Add altogether). A row's source is a field in the row
// since Nov 25 (board N4), not a screen over it, behind Add a page. Not walk(): a reload on the
// form is Find again, since what was typed isn't kept, and the address says
// so in place. Writes nothing: nothing is added.
test('Add a place: Find, the form, a row with its source field', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places?add=synagogue`)
  const find = page.getByLabel(/^Find the /)
  const form = visible(page, page.getByRole('button', { name: /^Usual weekday times/ }))
  const row = visible(page, page.getByRole('button', { name: 'Add a minyan' }))
  const field = visible(page, page.getByTestId('source-field'))
  const at = (query: string) => expect.poll(() => new URL(page.url()).search).toBe(query)
  await expect(find).toBeVisible()

  await page.getByRole('button', { name: 'Fill it in yourself' }).click()
  await expect(form).toBeVisible()
  await at('?add=synagogue&step=finish')
  await form.click()
  await expect(row).toBeVisible()
  await at('?add=synagogue&step=finish&row=minyans%3Aweekday')
  // The source is asked for in the row, inside its box: no screen over it,
  // and only once Add a page is tapped (Nov 25).
  await expect(field).toHaveCount(0)
  await page.getByRole('button', { name: 'Add a page' }).click()
  await expect(field).toBeVisible()
  await expect(field).toHaveAttribute('placeholder', 'A page’s link')
  await expect(page.getByRole('heading', { name: 'Add a source' })).toHaveCount(0)

  await page.goBack()
  await expect(form).toBeVisible()
  await expect(row).not.toBeVisible()
  await page.goBack()
  await expect(find).toBeVisible()
  await at('?add=synagogue')
  for (const shows of [form, row]) {
    await page.goForward()
    await expect(shows).toBeVisible()
  }

  await page.reload()
  await expect(find).toBeVisible()
  await at('?add=synagogue')
  // And the form, opened again, is an entry again.
  await page.getByRole('button', { name: 'Fill it in yourself' }).click()
  await at('?add=synagogue&step=finish')
  await page.goBack()
  await expect(find).toBeVisible()
})

// Add's steps (board U2, Nov 26; boards N2 and M4, Dec 24): the two ways,
// by hand's pages, then finding it, each an entry, so Back steps through
// them and Forward and a reload land on each. Writes nothing.
test('Add a place: the two ways, by hand’s pages, then Find, Back through all three', async ({ page }) => {
  await page.goto(`/${TEST_COMMUNITY}/admin/places`)
  const list = page.getByRole('region', { name: 'Places' })
  const ways = page.getByRole('button', { name: /^Have the guide add it/ })
  const what = page.getByRole('heading', { name: 'Which page is it for?' })
  const find = page.getByLabel(/^Find the /)
  const at = (query: string) => expect.poll(() => new URL(page.url()).search).toBe(query)
  await expect(list).toBeVisible()

  await page.getByRole('button', { name: 'Add a place' }).click()
  await expect(ways).toBeVisible()
  await at('?add=')
  await page.getByRole('button', { name: /^Fill it in yourself/ }).click()
  await expect(what).toBeVisible()
  await at('?add=&how=hand')
  await page.getByRole('button', { name: /^Synagogue/ }).click()
  await expect(find).toBeVisible()
  await at('?add=synagogue&from=pick')

  // The screen's own Back, then the browser's.
  await page.getByRole('button', { name: /Back/ }).first().click()
  await expect(what).toBeVisible()
  await at('?add=&how=hand')
  await page.goBack()
  await expect(ways).toBeVisible()
  await at('?add=')
  await page.goBack()
  await expect(list).toBeVisible()
  await page.goForward()
  await expect(ways).toBeVisible()
  await page.goForward()
  await expect(what).toBeVisible()
  await page.goForward()
  await expect(find).toBeVisible()

  await page.reload()
  await expect(find).toBeVisible()
  await page.goBack()
  await expect(what).toBeVisible()
  await page.reload()
  await expect(what).toBeVisible()
  // By hand's own Back is the two ways; theirs is the list.
  await page.getByRole('button', { name: /Add to the guide/ }).click()
  await expect(ways).toBeVisible()
  await at('?add=')
  // The guide's form is an entry of its own too.
  await ways.click()
  await expect(page.getByRole('textbox', { name: 'What is it?' })).toBeVisible()
  await at('?add=&how=guide')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'What is it?' })).toBeVisible()
  await page.goBack()
  await expect(ways).toBeVisible()
  await page.getByRole('button', { name: '‹ Places' }).click()
  await expect(list).toBeVisible()
  await at('')
})
