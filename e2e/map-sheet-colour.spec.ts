import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The phone Map's sheet is one colour with a place in it (the owner,
// Dec 29: "the drag bar is the other color"). In dark mode a listing's
// ground is the page's black and the sheet's is one step lighter, so the
// handle's strip showed as a grey band over the listing. Light mode has
// both white, which is how it was missed.
test('the Map sheet’s handle strip is the listing’s colour, in dark mode too', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const sheet = page.getByTestId('map-sheet')
  const ground = (testId: string) => page.getByTestId(testId).evaluate((el) => getComputedStyle(el).backgroundColor)
  const listGround = await ground('map-sheet')

  const row = page.getByTestId('sheet-scroll').getByTestId('nearby-name').first()
  const at = (await row.boundingBox())!
  await page.touchscreen.tap(at.x + 20, at.y + at.height / 2)
  await expect(page.getByTestId('map-listing')).toBeVisible()
  const placeGround = await ground('place-scroll')
  expect(placeGround, 'dark mode: a listing’s ground is not the list’s').not.toBe(listGround)
  await expect.poll(() => ground('map-sheet'), 'the sheet, handle strip included').toBe(placeGround)

  // Put away, the list has its own colour back.
  await page.getByTestId('place-close').click()
  await expect(page.getByTestId('map-listing')).toHaveCount(0)
  await expect.poll(() => ground('map-sheet')).toBe(listGround)
  await expect(sheet).toBeVisible()
})
