import { expect, test } from '@playwright/test'
import { categories, categoryAddButton, categoryWithListings, defaultCommunity, ready, needs } from './helpers'

// One sheet at a time on a phone (Oct 10): Edit under a listing's box used
// to slide a second sheet up over the listing's. Now it is the one sheet
// over the listing's page (job 18), with Back, and the listing comes back where it was scrolled to.
// That last part is only visible in a real browser: the edit's code loading
// the first time hid the listing for a moment, which reset its scroll.
// Read-only: it opens the edit and goes back without sending.
test('Edit under a listing’s box is the one sheet, over the listing’s page, and Close returns to it where it was', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  // A shul with usual Shabbos times: its next seven days have an Edit.
  let found: { category: string; id: string; name: string } | null = null
  for (const c of await categories(request, community)) {
    const fields = (c as { detailFields?: { key: string; type: string }[] }).detailFields ?? []
    const key = fields.find((f) => f.type === 'minyanim')?.key
    if (!key) continue
    const body = await (await request.get(`/api/resources?category=${c.id}&community=${community}`)).json()
    const shul = (body.resources as Record<string, unknown>[]).find((r) =>
      ((r[key] as { days?: string[] }[] | undefined) ?? []).some((m) => m.days?.includes('sat')),
    )
    if (shul) {
      found = { category: c.id, id: String(shul.id), name: String(shul.name) }
      break
    }
  }
  needs(found, 'No shul with usual Shabbos times')

  await page.goto(`/${community}/${found!.category}?item=${found!.id}`)
  await ready(page)
  // A phone's listing is a page (job 18), so the place it was scrolled to
  // is the window's.
  const listing = page.getByTestId('listing-page')
  await expect(listing.getByRole('heading', { name: found!.name, exact: true })).toBeVisible()
  // One list of the next seven days (Dec 20): its Edit, the week's times
  // or the usual ones.
  const edit = listing.getByTestId('davening-next-days').getByRole('button', { name: 'Edit', exact: true })
  // Scrolled on purpose, to just above the Edit: since the one 7-day list
  // (Dec 20) the Edit is near the top of the page, so bringing it into
  // view no longer scrolls at all, and "returns to where it was" was
  // checked against the top of the page, which proves nothing (found by
  // the full run, Dec 23).
  await edit.evaluate((el) => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 140)))
  const scrolled = await page.evaluate(() => window.scrollY)
  expect(scrolled).toBeGreaterThan(0)

  await edit.click()
  const box = page.getByRole('dialog', { name: /^(Usual times|This week’s schedule)$/ })
  await expect(box).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)

  // The sheet has no ✕ of its own now (Dec 29, the site's one sheet): it
  // is pulled down, tapped outside of, or closed from the keyboard.
  await page.keyboard.press('Escape')
  await expect(listing).toBeVisible()
  await expect(box).toBeHidden()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled)
})

// The user's note 11 (Oct 10): dragging a finger across what was written in
// the box, to select and copy it, moved the sheet instead. A real browser,
// because which element a drag starts in is hit-testing jsdom doesn't do.
// Whether iOS's own selection handles then behave can only be seen on a
// phone.
test('dragging across the box’s text selects it, and leaves the sheet where it is', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await categoryAddButton(page).click()
  const sheet = page.getByRole('dialog', { name: 'Tell us' })
  const box = sheet.getByLabel('Your message')
  await box.fill('Shacharis moved to 7:15 this week, Mincha stays at 1:45')
  // Measured once the sheet has slid up. Measured during it, the box's
  // corner was a spot it had already left, below the screen's edge: the
  // drag started on the sheet, not the text, and rightly raised it (about
  // one run in seven, Oct 16).
  await sheet.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)))
  const height = await sheet.evaluate((e) => e.getBoundingClientRect().height)

  const at = (await box.boundingBox())!
  const [x, y] = [at.x + at.width - 10, at.y + at.height - 10]
  // The drag must start in the text, or this tests a different drag.
  expect(await box.evaluate((b, [x, y]) => document.elementFromPoint(x, y) === b, [x, y]), 'the drag starts in the box').toBe(true)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(at.x + 10, at.y - 150, { steps: 10 })
  await page.mouse.up()

  expect(await sheet.evaluate((e) => e.getBoundingClientRect().height)).toBe(height)
})
