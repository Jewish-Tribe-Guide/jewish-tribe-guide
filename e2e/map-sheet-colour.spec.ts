import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The phone Map's sheet is one colour, list or place (the owner, Dec 29:
// "the drag bar is the other color"; "the listing color being different
// than list"). In dark mode a listing sits on the page's black on its own
// page, and the sheet is one step lighter: in the one sheet that made a
// grey band over a black listing, and then a sheet that flipped colour
// on a tap. What is in a sheet sits on the sheet's grey, its boxes a step
// lighter again, as Apple's sheets are. Light mode has all of it white,
// which is how it was missed.
test('the Map sheet is one colour with the list or a place in it, in dark mode too', { tag: '@mobile' }, async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const ground = (testId: string) => page.getByTestId(testId).evaluate((el) => getComputedStyle(el).backgroundColor)
  const listGround = await ground('map-sheet')
  // The list has no box of its own: its rows sit straight on the sheet,
  // which is the container already (the owner, on a box a step lighter
  // than its sheet: "it feels weird").
  const rows = await page.getByTestId('nearby-places').evaluate((el) => {
    const bgs = new Set<string>()
    for (const n of [el, ...el.querySelectorAll('[data-testid="nearby-name"]')]) {
      for (let at: Element | null = n; at && at !== el.parentElement; at = at.parentElement) {
        const bg = getComputedStyle(at).backgroundColor
        if (bg !== 'rgba(0, 0, 0, 0)') bgs.add(bg)
      }
    }
    return [...bgs]
  })
  expect(rows.filter((bg) => bg !== listGround), 'nothing in the list is another grey than the sheet').toEqual([])
  expect(await page.getByTestId('nearby-places').evaluate((el) => getComputedStyle(el).borderRadius), 'no box').toBe('0px')

  const row = page.getByTestId('sheet-scroll').getByTestId('nearby-name').first()
  const at = (await row.boundingBox())!
  await page.touchscreen.tap(at.x + 20, at.y + at.height / 2)
  const listing = page.getByTestId('map-listing')
  await expect(listing).toBeVisible()

  expect(await ground('map-sheet'), 'the sheet, handle strip included').toBe(listGround)
  expect(await ground('place-scroll'), 'the listing in it').toBe(listGround)
  // Its boxes still stand off it: a step lighter than the sheet.
  const boxes = await listing.evaluate((el, sheet) => {
    const seen = new Set<string>()
    for (const n of el.querySelectorAll('*')) {
      const bg = getComputedStyle(n).backgroundColor
      if (bg !== 'rgba(0, 0, 0, 0)' && bg !== sheet) seen.add(bg)
    }
    return [...seen]
  }, listGround)
  expect(boxes, 'a box in the listing').toContain('rgb(44, 44, 46)')
})
