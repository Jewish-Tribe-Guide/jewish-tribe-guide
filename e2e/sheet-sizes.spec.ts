import { expect, test } from '@playwright/test'
import { categoryWithHoursField, defaultCommunity, ready } from './helpers'

// The site's sheet at half (docs/one-sheet-plan.md), on Add, whose first
// step is short and has a box that takes the focus as it opens.
//
// Dec 29, caught by a photograph, not a test: "half" was measured from the
// sheet's own height, so a sheet holding little sat well under half; and
// going to full when its box took the focus meant Add opened at full, since
// its box takes the focus at once (which raises no keyboard on a phone).
// Half is half the screen whatever it holds, and a tap in the box is what
// takes it to full, where the keyboard leaves it room.
test('a half sheet opens at half whatever it holds, and a tap in its box takes it to full', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  // A category of places with hours: its Add starts by finding the place
  // on Google, a box.
  const { category } = await categoryWithHoursField(request, community)
  await page.goto(`/${community}/${category.id}?form=create`)
  await ready(page)
  const sheet = page.locator('[role="dialog"][data-sheet="half"]')
  await expect(sheet).toBeVisible()
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come to rest').toBe(0)
  await settled()
  const viewport = page.viewportSize()!
  // Its own box, not the hidden one that catches form-filling robots.
  const box = sheet.locator('input:not([tabindex="-1"])').filter({ visible: true }).first()
  await expect(box, 'its box has the focus as it opens').toBeFocused()
  expect(Math.abs((await sheet.boundingBox())!.y - viewport.height / 2), 'and it is still at half').toBeLessThanOrEqual(2)

  await box.click()
  await settled()
  expect((await sheet.boundingBox())!.y, 'a tap in the box takes it to full').toBeLessThan(80)
  await expect(sheet).toBeVisible()
})
