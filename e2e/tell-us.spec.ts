import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { addButton, categoryAddButton, categoryWithListings, defaultCommunity, ready } from './helpers'

// Tell us (tracker 115, Dec 6): one box on every screen but the Map
// (decided Oct 5), sent as it's written. "Add a place yourself", a row
// under it (P2) that opened a form to fill in, went on Dec 24: a new place
// is sent in words and fills itself in. Read-only like everything in e2e/: nothing here reads a
// message or sends one (that would call the AI and file a suggestion).

test('the home page’s Tell us opens the box, the one way in', async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)

  await addButton(page).click()
  const box = page.getByRole('dialog', { name: 'Tell us' })
  await expect(box.getByLabel('Your message')).toHaveAttribute('placeholder', /^e\.g\. /)
  await expect(box.getByTestId('read-by-ai')).toHaveCount(0)
  await expect(box.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
  await expect(box.getByRole('button', { name: 'Add a place yourself' })).toHaveCount(0)
})

test('a category’s Tell us is sent as it is, with no form to fill in under it', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)

  await categoryAddButton(page).click()
  const box = page.getByRole('dialog', { name: 'Tell us' })
  // Sent as it is (Nov 27, board S1b): no AI tag, since the sender checks
  // nothing; an admin checks what the AI reads from it.
  await expect(box.getByTestId('read-by-ai')).toHaveCount(0)
  await box.getByLabel('Your message').fill('Acme on 5th has challah')
  await expect(box.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
  await expect(box.getByRole('button', { name: 'Add a place yourself' })).toHaveCount(0)
})

// Board P4: Send answers at once with Sent, and You lists what this phone
// sent; tapping it opens what was sent (take 2, Dec 11), Live with a way
// to the listing. Both of the post's routes are answered
// here, so nothing is kept or read (e2e writes nothing).
test('a post sent from the box says Sent, and You lists it with where it stands', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const ID = '00000000-aaaa-4aaa-8aaa-0000000e2e01'
  const href = `/${community}/${category.id}/a-place`
  let sent: string | null = null
  await page.route('**/api/message/queue**', async (route) => {
    sent = route.request().postDataBuffer()?.toString() ?? ''
    await route.fulfill({ json: { ok: true, id: ID } })
  })
  await page.route('**/api/updates**', (route) => route.fulfill({ json: { ok: true, statuses: { [ID]: { state: 'live', href, at: new Date().toISOString() } } } }))
  await page.goto(`/${community}/${category.id}`)
  await ready(page)

  await categoryAddButton(page).click()
  const box = page.getByRole('dialog', { name: 'Tell us' })
  await box.getByLabel('Your message').fill('Acme on 5th has challah')
  await box.getByRole('button', { name: 'Send', exact: true }).click()
  const done = page.getByTestId('tell-us-sent')
  await expect(done).toContainText('Sent. Thank you.')
  await expect(done).toContainText('Someone who keeps the guide will check it.')
  expect(sent).toContain('Acme on 5th has challah')
  await done.getByRole('button', { name: 'Done' }).click()

  await page.goto(`/${community}/you`)
  const yours = page.getByTestId('you-updates')
  await expect(yours.getByTestId('you-update')).toHaveCount(1)
  await expect(yours.getByTestId('you-update')).toContainText('Acme on 5th has challah')
  await expect(yours.getByTestId('you-update-state')).toHaveText('Live')
  await yours.getByTestId('you-update-open').click()
  await expect(page).toHaveURL(/sheet=update%2F/)
  const what = page.getByTestId('you-update-sheet')
  await expect(what).toContainText('Acme on 5th has challah')
  await expect(what.getByTestId('you-update-see')).toHaveAttribute('href', href)
  await page.goBack()
  await expect(what).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/${community}/you$`))
})

// Oct 27, the user: on a phone "you don't necessarily notice the 'fill it
// in yourself' option", and closing it is "a sudden shift in the background
// lighting" that a listing doesn't have. At half height the link sat under
// the screen's edge; the box now opens at its content's height. And it was
// taken off the page the moment it closed, its dimmed backdrop with it, in
// one frame; it slides and fades away now, as a listing does.
// (That link went on Dec 24; the same holds for Send, the box's last row.)
// MobileSheet's HALF_FRACTION: a sheet opens no shorter than this.
const HALF = 0.5

test.describe('the box on a phone', { tag: '@mobile' }, () => {

  test('opens tall enough to show Send, and no taller', async ({ page }) => {
    // A phone with Safari's bars showing: shorter than the emulated screen.
    await page.setViewportSize({ width: 375, height: 660 })
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    await addButton(page).click()
    const box = page.getByRole('dialog', { name: 'Tell us' })
    const link = box.getByRole('button', { name: 'Send', exact: true })
    await expect(link).toBeVisible()
    // Once it has finished sliding up.
    await expect.poll(async () => (await box.boundingBox())?.y).toBeLessThan(660)
    await page.waitForTimeout(400)
    const sheet = (await box.boundingBox())!
    const yourself = (await link.boundingBox())!
    expect(yourself.y + yourself.height, 'the row is on the screen').toBeLessThanOrEqual(660)
    // Ends under it, or at the sheet's half-screen floor when there's less
    // than that to show.
    const gap = sheet.y + sheet.height - (yourself.y + yourself.height)
    expect(gap < 60 || Math.abs(sheet.height - 660 * HALF) <= 2, `and the box ends under it (${gap}px below, ${sheet.height}px tall)`).toBe(true)
    expect(sheet.height, 'not the full height').toBeLessThan(660 - 76)
  })

  test('closing slides and fades it away, as a listing does', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    await addButton(page).click()
    await page.getByRole('dialog', { name: 'Tell us' }).getByLabel('Your message').fill('Acme on 5th has challah')
    await page.waitForTimeout(400)
    // Timed in the page: Playwright's own round trips are slower than the slide.
    // With words typed it asks first (Dec 29, "Discard changes?"); Discard
    // is what closes it.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog', { name: 'Discard changes?' })).toBeVisible()
    const shownAfter60ms = await page.evaluate(async () => {
      ;[...document.querySelectorAll<HTMLButtonElement>('[data-testid="sheet-discard"] button')].find((b) => b.textContent === 'Discard')!.click()
      await new Promise((r) => setTimeout(r, 60))
      return !!document.querySelector('[role=dialog][aria-label="Tell us"]')
    })
    expect(shownAfter60ms, 'still sliding away 60ms after closing').toBe(true)
    await expect(page.getByRole('dialog', { name: 'Tell us' })).toHaveCount(0)

    // And opened again, it starts over.
    await addButton(page).click()
    await expect(page.getByRole('dialog', { name: 'Tell us' }).getByLabel('Your message')).toHaveValue('')
  })
})

test('the Map has no “+” on a phone', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  // On a phone the Map hides the header, so wait for its own search box:
  // a page that hasn't rendered would have no Add either.
  await page.getByPlaceholder(/Search name, address/).filter({ visible: true }).waitFor()
  await expect(addButton(page)).toHaveCount(0)
})

// D1 (Nov 27): a computer's header has Tell us, but the full-screen Map
// paints over the header and carries none of its own (the user, Nov 27:
// "don't have add or update button in map").
test('the Map has no Tell us on a computer', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await page.getByPlaceholder(/Search name, address/).filter({ visible: true }).waitFor()
  const add = page.getByRole('button', { name: 'Tell us', exact: true })
  // The header's copy is still in the page, under the Map: nothing a
  // click reaches.
  for (const one of await add.all()) {
    if (!(await one.isVisible())) continue
    const box = (await one.boundingBox())!
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
    expect(hit, 'a click there reaches the Map, not Tell us').not.toBe('Tell us')
  }
  await expect(page.getByTestId('map-add')).toHaveCount(0)
})

async function openFirstListing(page: Page, request: APIRequestContext) {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const listing = body.resources[0] as { id: string; name: string }
  await page.goto(`/${community}/${category.id}?item=${listing.id}`)
  await ready(page)
  return listing
}

// On a computer the header's Tell us, beside an open listing, tells about
// it. A click here fails if anything covers it.
test('the header’s Tell us tells about the open listing on a computer', { tag: '@desktop' }, async ({ page, request }) => {
  const listing = await openFirstListing(page, request)
  await categoryAddButton(page).click()
  const about = page.getByRole('dialog', { name: 'Tell us' })
  await expect(about.getByTestId('tell-us-about')).toContainText(listing.name)
})

// Dec 11: no Tell us floats over an open listing on a phone ("we also
// don't need tell us in the listing now that we have it up top").
test('no Tell us floats over an open listing on a phone', { tag: '@mobile' }, async ({ page, request }) => {
  await openFirstListing(page, request)
  await expect(page.getByRole('button', { name: 'Edit listing' }).filter({ visible: true })).toBeVisible()
  await expect(page.getByTestId('tell-us-button')).toHaveCount(0)
})

// Oct 15: an open listing's Edit listing opens the editor itself, not the
// box about it ("show actual edit. Not AI").
test('an open listing’s Edit listing opens the editor, not the box about that listing', async ({ page, request }) => {
  const listing = await openFirstListing(page, request)
  await page.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).click()
  // The listing-shaped editor, which says it has nothing to send yet.
  await expect(page.getByRole('button', { name: 'No changes yet' }).filter({ visible: true })).toBeVisible()
  await expect(page.getByRole('dialog', { name: `Update ${listing.name}` })).toHaveCount(0)
})
