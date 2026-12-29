import { expect, test, type Page } from '@playwright/test'
import { categoryAddButton, categoryWithListings, defaultCommunity, homeSearchBox, ready } from './helpers'

// ── A keyboard and a screen reader can use the dialogs and the search (Nov 20) ──
// The health sweep found that no dialog or sheet moved the focus: Add opened
// its box, the focus stayed on the button behind it, and Tab walked the page
// under the backdrop. And a search said nothing to a screen reader as its
// results changed. useDialogFocus and SearchAnnouncer are the fixes; this is
// where they're proved, in a real browser, since jsdom moves no focus on Tab
// and has no idea what a browser counts as reachable.

const NOTHING = 'zqxw qvvjk'

// The box, on a computer (a dialog that says it's modal) or a phone (the
// site's sheet, whose library keeps the focus in by making the page under
// it inert instead of saying aria-modal; Dec 29).
const BOX = '[role="dialog"][aria-modal="true"], [role="dialog"][data-sheet]'
const inDialog = (page: Page) => page.evaluate((box) => !!document.activeElement?.closest(box), BOX)
// What has the focus, for a failure's message.
const focused = (page: Page) => page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160) ?? 'nothing')

test('the Add box takes the focus, keeps it on Tab, and gives it back on Escape', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)

  const add = categoryAddButton(page)
  await add.focus()
  await page.keyboard.press('Enter')
  const dialog = page.locator(BOX)
  await expect(dialog).toBeVisible()
  await expect.poll(() => inDialog(page), { message: 'the focus went into the box' }).toBe(true)

  // Round it more than once both ways: a control the browser can reach and
  // the trap doesn't count would let the focus out at one end.
  for (let i = 1; i <= 20; i++) {
    await page.keyboard.press('Tab')
    expect(await inDialog(page), `Tab ${i} left the box, for ${await focused(page)}`).toBe(true)
  }
  for (let i = 1; i <= 20; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await inDialog(page), `Shift+Tab ${i} left the box, for ${await focused(page)}`).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(add).toBeFocused()
})

test('a search on the home tells a screen reader what it found', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}`)
  await ready(page)
  // A phone's search screen says it inside itself: a modal dialog hides
  // the page under it from a screen reader.
  const box = await homeSearchBox(page)
  const said = page.getByTestId('search-announcer')
  await expect(said).toHaveCount(1)
  if (await page.getByTestId('search-screen').isVisible()) await expect(page.getByTestId('search-screen').getByTestId('search-announcer')).toHaveCount(1)
  await expect(said).toHaveAttribute('role', 'status')
  await expect(said).toHaveText('')

  await box.fill(category.pluralLabel)
  await expect(said).toHaveText(/^\d+ results?$/)
  await box.fill(NOTHING)
  await expect(said).toHaveText(`Nothing found for “${NOTHING}”`)
})

test('a search on a category page tells a screen reader how many listings it found', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const listed = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const name: string = listed.resources[0].name
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  const said = page.getByTestId('search-announcer')
  await expect(said).toHaveAttribute('role', 'status')
  await expect(said).toHaveText('')

  const box = page.getByRole('searchbox', { name: `Search ${category.pluralLabel}` }).filter({ visible: true })
  await box.fill(name)
  await expect(said).toHaveText(/^\d+ listings?$/)
  await box.fill(NOTHING)
  await expect(said).toHaveText(`Nothing found for “${NOTHING}”`)
})

test('a search on You tells a screen reader what it found', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  // One place saved first: an empty You on a computer leads with "Pick your
  // shul" (job 20, Dec 16), and its Add a place card comes once there's one.
  const first = ((await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()).resources as { id: string }[])[0]
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), ['jpc:pinned-listings', JSON.stringify([{ id: first.id, categoryId: category.id }])])
  await page.goto(`/${community}/you`)
  await ready(page)
  // Since Dec 11 the search is in "Add to You": "+ Add a place" on a phone,
  // the Add a place card on a computer.
  await page.getByRole('button', { name: /^Add a place/ }).filter({ visible: true }).first().click()
  const box = page.getByRole('dialog', { name: 'Add to You' }).getByRole('textbox')
  // A computer's window starts in the box; a phone's sheet opens on shuls
  // to pick, and the keyboard waits for a tap (board Y1, Dec 24).
  if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(box).toBeFocused()
  else await expect(box).toBeVisible()
  const said = page.getByTestId('search-announcer')
  await expect(said).toHaveAttribute('role', 'status')
  await expect(said).toHaveText('')

  await box.fill(category.pluralLabel)
  await expect(said).toHaveText(/^\d+ results?$/)
  await box.fill(NOTHING)
  await expect(said).toHaveText(`Nothing found for “${NOTHING}”`)
})
