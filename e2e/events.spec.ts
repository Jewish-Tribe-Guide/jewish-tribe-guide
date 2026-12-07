import { expect, test, type APIRequestContext } from '@playwright/test'
import { categories, openAddAPlace, defaultCommunity, needs, ready } from './helpers'

// Events, the second model (boards N1–N8, Dec 5): an event is its own
// listing on a page with a When field, listed by day with the ones gone by
// left out. One with a Hosted by links to its host's listing, and the host's
// listing says "Events here · N coming up", which opens the events page
// narrowed to it (?host=). The seed's fixture (scripts/seed-test-fixtures.sql)
// gives philly such a page: three hosted by one shul, one gone by.

const ADDRESS_WAIT = 15_000

type Listing = { id: string; name: string; category: string } & Record<string, unknown>

async function eventsPage(request: APIRequestContext, community: string) {
  const all = (await categories(request, community)) as ({ id: string; detailFields?: { key: string; type: string }[] })[]
  const page = all.find((c) => (c.detailFields ?? []).some((f) => f.type === 'when'))
  needs(page, 'a page with a When field')
  const fields = page.detailFields ?? []
  const whenKey = fields.find((f) => f.type === 'when')!.key
  const hostKey = fields.find((f) => f.type === 'host')?.key
  needs(hostKey, 'a Hosted by field on the events page')
  const res = await request.get(`/api/resources?community=${community}`)
  const body = await res.json()
  const listings = (body.resources ?? []) as Listing[]
  const events = listings.filter((l) => l.category === page.id)
  const dateOf = (l: Listing) => ((l[whenKey] as { date?: string } | null)?.date ?? '9999-12-31')
  const hostOf = (l: Listing) => (l[hostKey] as { id?: string; name?: string } | null) ?? null
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  const hosted = events.filter((e) => hostOf(e)?.id)
  const hostId = hosted[0] ? hostOf(hosted[0])!.id! : undefined
  needs(hostId, 'an event with a host')
  const host = listings.find((l) => l.id === hostId)
  needs(host, 'the host listing, approved')
  const coming = events.filter((e) => dateOf(e) >= today).sort((a, b) => dateOf(a).localeCompare(dateOf(b)))
  const gone = events.filter((e) => dateOf(e) < today)
  const atHost = coming.filter((e) => hostOf(e)?.id === hostId)
  return { page: page.id, coming, gone, host, atHost, hostOf }
}

test('the events page lists what is to come, soonest first, and leaves out what is gone', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const ev = await eventsPage(request, community)
  needs(ev.coming.length > 1 ? true : null, 'two events to come')
  needs(ev.gone[0], 'an event gone by')

  await page.goto(`/${community}/${ev.page}`)
  await ready(page)
  const main = page.locator('main')
  for (const e of ev.coming) await expect(main.getByText(e.name, { exact: true }).first()).toBeVisible()
  await expect(main.getByText(ev.gone[0].name, { exact: true })).toHaveCount(0)
  // Soonest first.
  const first = await main.getByText(ev.coming[0].name, { exact: true }).first().boundingBox()
  const last = await main.getByText(ev.coming.at(-1)!.name, { exact: true }).first().boundingBox()
  expect(first!.y).toBeLessThan(last!.y)
})

test('a host’s listing leads to its events, narrowed to it', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const ev = await eventsPage(request, community)
  needs(ev.atHost[0], 'an event to come at the host')

  // The host's own page: "Events here · N coming up".
  await page.goto(`/${community}/${ev.host.category}/${ev.host.id}`)
  await ready(page)
  const here = page.getByTestId('listing-events')
  await expect(here).toContainText(`Events here · ${ev.atHost.length} coming up`)
  await here.click()

  // The events page, narrowed to the host.
  await expect(page).toHaveURL(new RegExp(`/${community}/${ev.page}\\?host=${ev.host.id}`), { timeout: ADDRESS_WAIT })
  const chip = page.getByTestId('host-filter')
  await expect(chip).toContainText(`At ${ev.host.name}`)
  const main = page.locator('main')
  for (const e of ev.atHost) await expect(main.getByText(e.name, { exact: true }).first()).toBeVisible()
  const elsewhere = ev.coming.filter((e) => ev.hostOf(e)?.id !== ev.host.id)
  for (const e of elsewhere) await expect(main.getByText(e.name, { exact: true })).toHaveCount(0)

  // × shows them all again, and the address says so.
  await chip.click()
  await expect(page).not.toHaveURL(/host=/, { timeout: ADDRESS_WAIT })
  for (const e of elsewhere) await expect(main.getByText(e.name, { exact: true }).first()).toBeVisible()
})

test('an event’s Hosted by leads to its host’s listing, and Back returns', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const ev = await eventsPage(request, community)
  needs(ev.atHost[0], 'an event to come at the host')

  // An event's own page names its host, a link to the host's listing; Back
  // returns to the event.
  const event = ev.atHost[0]
  await page.goto(`/${community}/${ev.page}/${event.id}`)
  await ready(page)
  // The address it settles on (an id becomes the listing's friendly one).
  await expect(page.getByTestId('listing-host-link')).toBeVisible()
  const eventUrl = page.url()
  const link = page.getByTestId('listing-host-link')
  await expect(link).toHaveText(ev.host.name)
  await link.click()
  await expect(page).toHaveURL(new RegExp(`/${community}/${ev.host.category}/`), { timeout: ADDRESS_WAIT })
  await expect(page.getByTestId('listing-events')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(eventUrl, { timeout: ADDRESS_WAIT })
  await expect(page.getByTestId('listing-host-link')).toBeVisible()
})

// Dec 5: an event isn't on Google, so the page's Add a place yourself opens
// on its own form, with nothing to search; Hosted by finds where it's held.
// Nothing is sent.
test('the events page’s Add opens on the event form', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const ev = await eventsPage(request, community)
  await page.goto(`/${community}/${ev.page}`)
  await ready(page)
  await openAddAPlace(page)
  const form = page.getByRole('dialog', { name: /^Add to / })
  await expect(form).toBeVisible()
  await expect(form.getByText('When', { exact: true }).first()).toBeVisible()
  await expect(page.getByPlaceholder('Search by name or address…')).toHaveCount(0)
})
