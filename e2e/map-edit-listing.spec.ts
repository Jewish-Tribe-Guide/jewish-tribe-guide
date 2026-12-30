import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// Edit listing on the phone Map turns the place into its editor, where it
// stands in the Map's sheet (the owner, Dec 29: "the behind the scenes of
// the listing"). It sat in the part-height sheet with its own ‹ beside
// the place's ✕, and its Send at the end of the scroll. Now the sheet
// goes all the way up, the ‹ is the one way out, and Send is pinned to
// the sheet's foot.
test('Edit listing in the Map’s sheet: all the way up, one Back, Send pinned, and back to the place as it was', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const sheet = page.getByTestId('map-sheet')
  await expect(sheet).toHaveAttribute('data-level', '1')
  const row = page.getByTestId('sheet-scroll').getByTestId('nearby-name').first()
  const at = (await row.boundingBox())!
  await page.touchscreen.tap(at.x + 20, at.y + at.height / 2)
  const listing = page.getByTestId('map-listing')
  await expect(listing).toBeVisible()
  const name = await listing.getByRole('heading').first().innerText()

  // Its button is at the end of the place: scrolled to in the place's own
  // scroller, and tapped as a finger does.
  const edit = listing.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).first()
  // Once the place has risen into the sheet and is at rest: its button is
  // found by where it is, and it is still moving for a third of a second
  // (a tap sent to where it had been missed it, 3 runs in 4, Dec 30).
  await expect.poll(() => page.getByTestId('place-scroll').evaluate((el) => el.getAnimations().length), 'the place has come to rest').toBe(0)
  await page.getByTestId('place-scroll').evaluate((el) => el.scrollTo(0, el.scrollHeight))
  const eb = (await edit.boundingBox())!
  await page.touchscreen.tap(eb.x + eb.width / 2, eb.y + eb.height / 2)

  const head = page.getByTestId('map-editor-head')
  await expect(head).toContainText('Edit listing')
  await expect(sheet).toHaveAttribute('data-level', '2')
  // One way out: no ✕ beside the ‹, and no second Back in the form.
  await expect(page.getByTestId('place-close')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Back' }).filter({ visible: true })).toHaveCount(1)

  // Send is pinned to the sheet's foot: on the screen without scrolling,
  // with nothing over it.
  const send = page.getByTestId('map-editor-foot').getByRole('button').first()
  await expect(send).toBeVisible()
  await expect.poll(() => send.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return r.bottom <= window.innerHeight && (top === el || el.contains(top))
  }), 'Send on the screen, nothing over it').toBe(true)

  // The ‹ steps back to the place, where the sheet was, its ✕ back.
  await head.getByRole('button').click()
  await expect(head).toHaveCount(0)
  await expect(listing.getByRole('heading').first()).toHaveText(name)
  await expect(sheet).toHaveAttribute('data-level', '1')
  await expect(page.getByTestId('place-close')).toBeVisible()
})
