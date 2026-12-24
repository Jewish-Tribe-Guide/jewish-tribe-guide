import { expect, test } from '@playwright/test'
import { categoryWithListings, defaultCommunity, ready, homeSearchBox, homeSearchShown, mapSearchBox } from './helpers'

// A search that finds nothing says so, with where to ask, as a category
// page's does, as it's typed: not only on Enter, which most people never
// press (the user, Oct 27). The map used to say "Turn on a category above"
// once searched, which is what it says when every category is off.

const NOTHING = 'zqxw qvvjk'

test('the home says it found nothing as it is typed', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}`)
  await ready(page)
  const box = await homeSearchBox(page)
  // Once the page is running: a kind of place's name shows its line.
  await box.fill(category.pluralLabel)
  await expect(homeSearchShown(page)).toBeVisible()
  await expect(page.getByTestId('search-nothing')).toHaveCount(0)

  await box.fill(NOTHING)
  await expect(page.getByTestId('search-nothing').filter({ visible: true })).toContainText(`Nothing in the guide for “${NOTHING}”.`)
})

test('the map says it found nothing as it is typed, and in the list once searched', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/map`)
  await ready(page)
  // On a phone the box opens the search screen (board S8), which says it
  // the home's way; a computer's box drops its own card.
  const box = await mapSearchBox(page)
  const nothing = page.getByTestId('ask-the-group').filter({ visible: true })

  // Words the search answers say nothing of the kind.
  await box.fill(category.pluralLabel)
  await page.waitForTimeout(300)
  await expect(nothing).toHaveCount(0)

  await box.fill(NOTHING)
  await expect(nothing).toContainText(`Nothing in the guide for “${NOTHING}”.`)

  await box.press('Enter')
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(NOTHING)
  await expect(nothing).toContainText(`Nothing in the guide for “${NOTHING}”.`)
  await expect(page.getByText('No places to show').filter({ visible: true })).toHaveCount(0)
})

// Tracker 115, one path for every Add: the map's nothing-found card gets
// the same Add as the home's. That was "Add a place" (S1), a form, until
// Dec 24: it is Tell us, with what was searched for written in.
test('the map’s nothing-found card adds the place, through Tell us', async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  // React must own the page before the click: Add is a document event the
  // site's Tell us button listens for, and a click before it hydrates is
  // lost (CI, PR 499, desktop: no dialog).
  await ready(page)
  const box = await mapSearchBox(page)
  await box.fill(NOTHING)
  const nothing = page.getByTestId('ask-the-group').filter({ visible: true })
  await nothing.getByRole('button', { name: `Add ${NOTHING}` }).click()
  await expect(page.getByRole('dialog', { name: 'Tell us' }).getByLabel('Your message')).toHaveValue(NOTHING)
})

// One look on every search (the user, Dec 15): a category page's had a
// card of its own, and on the phone's search screen the two buttons sat
// side by side for a short search and stacked for a long one. Now every
// search stacks them, the same width, Ask on top, whatever was typed.
async function stacked(nothing: import('@playwright/test').Locator) {
  const ask = await nothing.getByRole('button', { name: 'Ask in a WhatsApp group' }).boundingBox()
  const add = await nothing.getByRole('button', { name: /^Add / }).boundingBox()
  expect(ask && add, 'both buttons are shown').toBeTruthy()
  expect(add!.y, 'Add is under Ask').toBeGreaterThanOrEqual(ask!.y + ask!.height)
  expect(Math.abs(add!.width - ask!.width), 'the same width').toBeLessThan(1)
  expect(Math.abs(add!.x - ask!.x), 'lined up').toBeLessThan(1)
}

for (const words of ['qzx', 'zqxw qvvjk dry cleaner']) {
  test(`a category page and the home both stack Ask and Add, for “${words}”`, async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)
    await page.goto(`/${community}/${category.id}`)
    await ready(page)
    await page.getByRole('searchbox', { name: `Search ${category.label}` }).fill(words)
    const onCategory = page.getByTestId('ask-the-group').filter({ visible: true }).first()
    await expect(onCategory).toContainText(`for “${words}”.`)
    await stacked(onCategory)

    await page.goto(`/${community}`)
    await ready(page)
    await (await homeSearchBox(page)).fill(words)
    // A phone's opens its search screen (search-nothing), a computer's drops
    // the same box under it.
    const onHome = page.getByTestId('ask-the-group').or(page.getByTestId('search-nothing')).filter({ visible: true }).last()
    await expect(onHome).toContainText(`Nothing in the guide for “${words}”.`)
    await stacked(onHome)
  })
}

// The computer home's dropdown floats over the hero photo: without a panel
// of its own, the grey line and the buttons sat on the picture (Dec 15).
test('the computer home’s nothing-found sits on a panel, not the photo', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  await (await homeSearchBox(page)).fill(NOTHING)
  const nothing = page.getByTestId('search-nothing').filter({ visible: true })
  await expect(nothing).toContainText(`Nothing in the guide for “${NOTHING}”.`)
  expect(await nothing.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
})

// Nothing found sits in the middle of what's left above the keyboard, as
// WhatsApp's does, on a category page as on the home's search screen (the
// user, Dec 15). A category page's sat straight under its box.
test('a category page’s nothing-found sits as low as the home search’s', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const said = (where: string) => page.getByText(`Nothing in ${where} for “${NOTHING}”.`).filter({ visible: true })

  await page.goto(`/${community}`)
  await ready(page)
  await (await homeSearchBox(page)).fill(NOTHING)
  await expect(said('the guide')).toBeVisible()
  const onHome = (await said('the guide').boundingBox())!.y

  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('searchbox', { name: `Search ${category.pluralLabel}` }).fill(NOTHING)
  await expect(said(category.pluralLabel)).toBeVisible()
  const onCategory = (await said(category.pluralLabel).boundingBox())!.y
  expect(Math.abs(onCategory - onHome), `home ${onHome}, category ${onCategory}`).toBeLessThan(40)
})
