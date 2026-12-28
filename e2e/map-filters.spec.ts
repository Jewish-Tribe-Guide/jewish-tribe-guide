import { expect, test } from '@playwright/test'
import { categoryWithHoursField, defaultCommunity, needs, ready } from './helpers'

// The Map page's Filters (agreed Sep 30): one button before the category
// chips, opening the category pages' own sheet with a section per category
// showing. In a real browser because what matters here is real: the sheet
// over the full-screen map, the address bar it writes, and Escape closing
// the sheet without taking the map with it (the map's own Escape exits
// full screen, and both listen to the same key).

test('the Map page’s Filters: a section per category, its Open now in the link, and Escape closes only the sheet', async ({ page, request, isMobile }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithHoursField(request, community)
  // A night hour, when nothing is open. With exactly one place open the
  // Map opens it on its own (a lone match, as Google Maps does), closing
  // Filters, and the seed's one childcare place is open on weekdays: this
  // passed every night and failed by day (Dec 28).
  await page.clock.setFixedTime(new Date('2026-10-13T03:00:00-04:00'))

  await page.goto(`/${community}/map?cat=${category.id}`)
  await ready(page)

  await page.getByTestId('map-filters-button').filter({ visible: true }).click()
  const sheet = page.getByTestId('map-filters').filter({ visible: true })
  const section = sheet.getByTestId(`map-filters-${category.id}`)
  await expect(section).toBeVisible()

  await section.getByRole('switch', { name: 'Open now' }).click()
  await expect(section.getByRole('switch', { name: 'Open now' })).toBeChecked()
  // Open now for this category, written as the category's own. (With one
  // category keeping hours showing, it's also every one that does, so the
  // link may say open=1.)
  await expect.poll(() => new URL(page.url()).searchParams.get('open')).toMatch(new RegExp(`^(1|${category.id})$`))

  if (!isMobile) {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Filters' })).toHaveCount(0)
    // Still on the map, still filtered.
    expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
    // Shown on Filters itself, not as a line of chips (Oct 15).
    await expect(page.getByTestId('map-filters-button').filter({ visible: true })).toHaveAccessibleName(/^Filters, \d+ on$/)
    await expect(page.getByTestId('map-active-filters').filter({ visible: true })).toHaveCount(0)
  }
})

// Dec 28: with one place open, flipping Open now in Filters closed the
// sheet under the finger and opened that place (a lone match opens on its
// own, as Google Maps does). It waits for Filters to close now. Early on a
// Tuesday, when one of the seed's childcare places has opened and the
// other hasn't.
test('one place left by a filter opens only once Filters is closed', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithHoursField(request, community)
  await page.clock.setFixedTime(new Date('2026-10-13T06:45:00-04:00'))

  await page.goto(`/${community}/map?cat=${category.id}`)
  await ready(page)

  await page.getByTestId('map-filters-button').filter({ visible: true }).click()
  const filters = page.getByRole('dialog', { name: 'Filters' })
  const open = filters.getByTestId(`map-filters-${category.id}`).getByRole('switch', { name: 'Open now' })
  await open.click()
  await expect(open).toBeChecked()
  const show = filters.getByRole('button', { name: /^Show \d+ place/ })
  await expect(show).toBeVisible()
  const left = Number((await show.innerText()).match(/\d+/)?.[0])
  needs(left === 1 || null, `one ${category.label ?? category.id} place open early on a Tuesday`)
  // Still in Filters, and no place opened behind it.
  await expect(filters).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(1)

  await show.click()
  await expect(filters).toHaveCount(0)
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Directions' }).filter({ visible: true })).toBeVisible()
})
