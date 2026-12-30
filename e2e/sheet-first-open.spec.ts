import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The first sheet of a visit rises from the bottom like every one after
// it. A sheet's code is fetched the first time one is wanted, so it
// arrived already open and had nothing to rise from: the owner, Dec 29,
// "the first time I click filter it just kind of appears. after that it
// comes up from the bottom". Read frame by frame in the page: where the
// sheet's top is from the frame it first exists.
// Tell us is the sheet every page has; Filters is the same sheet.
test('the first sheet of a visit rises from the bottom, as the second does', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { tops: number[] }
    w.tops = []
    const look = () => {
      const sheet = document.querySelector('[data-sheet]')
      if (sheet) w.tops.push(Math.round(sheet.getBoundingClientRect().top))
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)

  const rise = async () => {
    await page.evaluate(() => ((window as unknown as { tops: number[] }).tops.length = 0))
    await page.getByRole('button', { name: 'Tell us' }).filter({ visible: true }).first().click()
    const sheet = page.locator('[data-sheet]')
    await expect(sheet).toBeVisible()
    await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length), 'come to rest').toBe(0)
    const tops = await page.evaluate(() => (window as unknown as { tops: number[] }).tops.slice())
    // How far above its first frame it came to rest.
    return Math.max(...tops) - tops[tops.length - 1]
  }
  const first = await rise()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-sheet]')).toHaveCount(0)
  const second = await rise()

  expect(second, 'the second open rises (the test reads what it means to)').toBeGreaterThan(100)
  expect(first, 'and so does the first').toBeGreaterThan(100)
})
