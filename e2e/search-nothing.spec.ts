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
  const nothing = page.getByTestId('ask-the-group').or(page.getByTestId('search-nothing')).filter({ visible: true })

  // Words the search answers say nothing of the kind.
  await box.fill(category.pluralLabel)
  await page.waitForTimeout(300)
  await expect(nothing).toHaveCount(0)

  await box.fill(NOTHING)
  await expect(nothing).toContainText(`Nothing in the guide for “${NOTHING}”.`)

  await box.press('Enter')
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(NOTHING)
  await expect(nothing.first()).toContainText(`Nothing in the guide for “${NOTHING}”.`)
  await expect(page.getByText('No places to show').filter({ visible: true })).toHaveCount(0)
})

// Tracker 115, one path for every Add: the map's nothing-found card gets
// the same Add as the home's, "Add a place" (S1), where the kind comes
// first. It had none.
test('the map’s nothing-found card adds the place, through Add a place', async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  // React must own the page before the click: Add is a document event the
  // site's Tell us button listens for, and a click before it hydrates is
  // lost (CI, PR 499, desktop: no dialog).
  await ready(page)
  const box = await mapSearchBox(page)
  await box.fill(NOTHING)
  const nothing = page.getByTestId('ask-the-group').or(page.getByTestId('search-nothing')).filter({ visible: true })
  await nothing.getByRole('button', { name: `Add ${NOTHING}` }).click()
  await expect(page.getByRole('dialog', { name: 'Add a place' })).toBeVisible()
})
