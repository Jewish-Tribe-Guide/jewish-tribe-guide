import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The Map page's list of places (the user, Oct 16):
// - Back from a place opened deep in the list landed at the list's top. It
//   comes back where it was now, on a phone's sheet and a computer's sidebar.
// - Lowered after scrolling, the phone's sheet showed a row cut off under
//   its line. Lowered, it's only its line now.
// Scroll offsets, sizes and clipping, so a real browser: jsdom lays nothing out.

/** Scrolls a list down, and opens the first place that's in view there. */
async function scrollAndOpen(page: Page, list: Locator, top: number) {
  await list.evaluate((el, y) => el.scrollTo(0, y), top)
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(top)
  const listBox = (await list.boundingBox())!
  const names = list.getByTestId('nearby-name')
  const count = await names.count()
  for (let i = 0; i < count; i++) {
    const b = await names.nth(i).boundingBox()
    if (b && b.y > listBox.y && b.y + b.height < listBox.y + listBox.height) {
      await names.nth(i).click()
      return
    }
  }
  throw new Error('no place in view in the list')
}

test('phone: Back from a place puts the sheet’s list where it was', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const list = page.getByTestId('sheet-scroll')
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()

  await scrollAndOpen(page, list, 400)
  // The listing opens in its own sheet over the map (Dec 13); Escape
  // closes it, as dragging it down or tapping the backdrop does.
  await expect(page.getByTestId('map-listing')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('map-listing')).toHaveCount(0)
  await expect(list.getByTestId('nearby-name').first()).toBeAttached()
  await expect.poll(() => list.evaluate((el) => el.scrollTop), 'the list is where it was').toBe(400)
})

test('phone: lowered after scrolling, the sheet is only its line', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const list = page.getByTestId('sheet-scroll')

  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()
  await list.evaluate((el) => el.scrollTo(0, 400))
  // A tap on the handle: half to full, then full to lowered.
  const handle = page.getByRole('button', { name: 'Drag to resize nearby list' })
  await handle.click()
  await handle.click()
  await expect(page.getByRole('button', { name: 'Expand nearby list' })).toBeVisible()
  // What shows of it: from its top to the foot of the map's box, which it
  // is moved down through (the library moves the sheet; its own height
  // doesn't change, as the hand-built one's did until Dec 29).
  const boxFoot = () => sheet.evaluate((el) => (el.parentElement as HTMLElement).getBoundingClientRect().bottom)
  await expect.poll(async () => Math.round((await boxFoot()) - (await sheet.boundingBox())!.y), 'it has settled lowered').toBe(64)

  // The list starts where the map's box ends, so none of it shows.
  expect((await list.boundingBox())!.y, 'none of the list shows under the line').toBeGreaterThanOrEqual((await boxFoot()) - 0.5)
})

test('computer: Back from a place puts the sidebar’s list where it was', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  // The sidebar can start closed here; open it as someone would.
  const show = page.getByRole('button', { name: 'Show sidebar' })
  if (await show.isVisible()) await show.click()
  const list = page.getByTestId('sidebar-scroll')
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()
  // Nor does it give sideways under a row's trackpad swipe (Oct 16). The
  // bounce itself needs a real trackpad; this is the setting that stops it.
  expect(await list.evaluate((el) => getComputedStyle(el).overscrollBehaviorX), 'no sideways rubber-band').toBe('none')
  expect(await list.evaluate((el) => getComputedStyle(el).overscrollBehaviorY), 'up and down kept to the list').toBe('contain')

  await scrollAndOpen(page, list, 400)
  const back = page.getByRole('button', { name: 'Back to results' }).filter({ visible: true })
  await expect(back).toBeVisible()
  await back.click()
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()
  await expect.poll(() => list.evaluate((el) => el.scrollTop), 'the list is where it was').toBe(400)
})
