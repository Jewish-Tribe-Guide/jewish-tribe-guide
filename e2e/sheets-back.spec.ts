import { expect, test, type Page } from '@playwright/test'
import { addButton, categories, categoryWithListings, defaultCommunity, needs, ready } from './helpers'

// Every sheet is an entry in the browser's history (the user, Dec 14: "when
// a sheet comes up and a user hits the back button it goes to the previous
// page"). A listing (?item=) and Filters (?sheet=filters) already were; How
// it works, Tell us, Add a minyan and a box's Edit were React state alone,
// so a phone's Back left the page under them. Now Back closes the sheet and
// stays where it was, and Forward opens it again. In a real browser: Next's
// router and popstate's order are real here and in no unit test (AGENTS.md).

const sheetParam = (page: Page) => new URL(page.url()).searchParams.get('sheet')

async function backClosesIt(page: Page, dialog: ReturnType<Page['getByRole']>, name: string) {
  const path = new URL(page.url()).pathname
  await expect(dialog).toBeVisible()
  await expect.poll(() => sheetParam(page)).toBe(name)
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  expect(new URL(page.url()).pathname, 'Back stays on the page').toBe(path)
  expect(sheetParam(page)).toBeNull()
  await page.goForward()
  await expect(dialog).toBeVisible()
}

test('How it works: Back closes it on the home, and a drag down closes it too', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  await page.getByTestId('how-we-keep-it-current').click()
  const sheet = page.getByRole('dialog', { name: 'How it works' })
  await backClosesIt(page, sheet, 'how-it-works')

  // Swipes down as the other sheets do (the user, Dec 14): a handle, no ✕.
  await expect(sheet.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
  // Measured once it has slid up, or the drag starts where it has left.
  await sheet.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)))
  const head = (await sheet.getByRole('heading', { name: 'How it works' }).first().boundingBox())!
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2)
  await page.mouse.down()
  await page.mouse.move(head.x + head.width / 2, head.y + 400, { steps: 10 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => sheetParam(page)).toBeNull()
  expect(new URL(page.url()).pathname).toBe(`/${community}`)
})

test('the site’s Tell us: Back closes it and stays on the page', async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/about`)
  await ready(page)
  await addButton(page).click()
  await backClosesIt(page, page.getByRole('dialog', { name: 'Tell us' }), 'tell-us')
})

test('a category page’s Tell us: Back closes it and stays on the page', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await addButton(page).click()
  await backClosesIt(page, page.getByRole('dialog', { name: 'Tell us' }), 'tell-us-here')
})

test('Add a minyan: Back closes it and stays on the minyanim', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const all = (await categories(request, community)) as (Awaited<ReturnType<typeof categories>>[number] & { detailFields?: { type: string }[] })[]
  let found = false
  for (const c of all.filter((c) => c.detailFields?.some((f) => f.type === 'minyanim'))) {
    await page.goto(`/${community}/${c.id}?davening=1`)
    await ready(page)
    if ((await page.getByTestId('minyanim-view').count()) > 0 && (await page.getByTestId('add-minyan').count()) > 0) {
      found = true
      break
    }
  }
  needs(found ? true : null, 'no minyanim view with Add a minyan')
  await page.getByTestId('add-minyan').click()
  await backClosesIt(page, page.getByRole('dialog', { name: /^Add a minyan/ }), 'add-minyan')
})

test('a box’s Edit on a listing: Back closes it and stays on the listing', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  // A shul with usual Shabbos times: its box has an Edit (one-sheet.spec).
  let found: { category: string; id: string; name: string } | null = null
  for (const c of await categories(request, community)) {
    const fields = (c as { detailFields?: { key: string; type: string }[] }).detailFields ?? []
    const key = fields.find((f) => f.type === 'minyanim')?.key
    if (!key) continue
    const body = await (await request.get(`/api/resources?category=${c.id}&community=${community}`)).json()
    const shul = (body.resources as Record<string, unknown>[]).find((r) => ((r[key] as { days?: string[] }[] | undefined) ?? []).some((m) => m.days?.includes('sat')))
    if (shul) {
      found = { category: c.id, id: String(shul.id), name: String(shul.name) }
      break
    }
  }
  needs(found, 'No shul with usual Shabbos times')
  await page.goto(`/${community}/${found!.category}?item=${found!.id}`)
  await ready(page)
  const listing = page.getByRole('dialog', { name: found!.name })
  await listing.getByTestId('davening-shabbos').getByRole('button', { name: 'Edit', exact: true }).click()
  const box = page.getByRole('dialog', { name: 'Usual Shabbos times' })
  await backClosesIt(page, box, 'edit-box')
  // The sheet's own Back steps back over its entry, to the listing.
  await box.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(box).toHaveCount(0)
  await expect(listing).toBeVisible()
  await expect.poll(() => sheetParam(page)).toBeNull()
  expect(new URL(page.url()).searchParams.get('item')).toBe(found!.id)
})

// The sheet takes focus itself when it opens, so a screen reader starts in
// it, and Safari on an iPhone drew its blue ring round the whole sheet: a
// blue curve along the top (the user's screenshot, Dec 14). Chrome draws it
// only after a key, so the sheet is opened with Enter here.
test('a sheet that took focus shows no ring round itself', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  const row = page.getByRole('button', { name: /^Show details for / }).first()
  await row.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('dialog')
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe('none')
})
