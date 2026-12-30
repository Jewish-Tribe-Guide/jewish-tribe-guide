import { expect, test, type Page } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// "Discard changes?" (the owner, Dec 29). A thumb on the dimmed page above
// a sheet, or a pull down a little too far, closed it over what had been
// typed, with no word. A sheet holding something unsent asks first, with
// an iPhone's two answers; one holding nothing closes as it always did.

async function openTellUs(page: Page) {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  await page.getByRole('button', { name: 'Tell us' }).filter({ visible: true }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Tell us' })
  await expect(sheet).toBeVisible()
  return sheet
}

// A finger pulling the sheet down by its header, far enough to close it.
async function pullDown(page: Page) {
  const head = (await page.getByRole('heading', { name: 'Tell us' }).boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const x = head.x + head.width / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: head.y + 10 }] })
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: head.y + 10 + i * 45 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test('a sheet with nothing typed closes on a tap outside it, unasked', { tag: '@mobile' }, async ({ page }) => {
  const sheet = await openTellUs(page)
  await page.touchscreen.tap(200, 40)
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('sheet-discard')).toHaveCount(0)
})

test('a tap outside a sheet with words typed asks; Keep editing leaves them; Discard closes it', { tag: '@mobile' }, async ({ page }) => {
  const sheet = await openTellUs(page)
  const box = sheet.getByLabel('Your message')
  await box.fill('Mama’s Pizza moved to 9th St')

  await page.touchscreen.tap(200, 40)
  const ask = page.getByRole('alertdialog', { name: 'Discard changes?' })
  await expect(ask).toBeVisible()
  await expect(sheet).toBeVisible()

  await ask.getByRole('button', { name: 'Keep editing' }).click()
  await expect(ask).toHaveCount(0)
  await expect(box).toHaveValue('Mama’s Pizza moved to 9th St')

  await page.touchscreen.tap(200, 40)
  await ask.getByRole('button', { name: 'Discard' }).click()
  await expect(sheet).toBeHidden()
})

test('a pull down on a sheet with words typed asks, and the sheet stays where it was', { tag: '@mobile' }, async ({ page }) => {
  const sheet = await openTellUs(page)
  const box = sheet.getByLabel('Your message')
  await box.fill('Closed for good')
  await page.keyboard.press('Tab')
  const top = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  // Once it has finished rising: the first sheet of a visit rises too now.
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length), 'come to rest').toBe(0)
  const before = await top()

  await pullDown(page)
  await expect(page.getByRole('alertdialog', { name: 'Discard changes?' })).toBeVisible()
  await expect.poll(top, 'back where it rested').toBe(before)
  await expect(box).toHaveValue('Closed for good')
})
