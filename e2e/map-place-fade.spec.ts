import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// A place fades in over the Map's list, and fades out over it when it's
// put away (the owner, Dec 29, tapping a place in the list: "it might pop
// up instead of transition"). The two swapped in one frame. Read frame by
// frame in the page: how see-through the place is, and whether it is on
// its way out.
test('a place fades in over the Map’s list and out again, and is gone soon after', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { frames: { t: number; opacity: number; leaving: boolean }[] }
    w.frames = []
    const look = () => {
      const place = document.querySelector('[data-testid="place-scroll"]')
      if (place) w.frames.push({ t: Math.round(performance.now()), opacity: Number(getComputedStyle(place).opacity), leaving: place.hasAttribute('data-leaving') })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const row = page.getByTestId('sheet-scroll').getByTestId('nearby-name').first()
  const at = (await row.boundingBox())!
  await page.touchscreen.tap(at.x + 20, at.y + at.height / 2)
  const place = page.getByTestId('place-scroll')
  await expect(place).toBeVisible()
  await expect.poll(() => place.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  const frames = () => page.evaluate(() => { const w = window as unknown as { frames: { t: number; opacity: number; leaving: boolean }[] }; const f = w.frames.slice(); w.frames.length = 0; return f })
  const coming = await frames()
  expect(coming[0].opacity, 'it starts see-through').toBeLessThan(0.5)
  expect(coming.some((f) => f.opacity > 0.2 && f.opacity < 0.9), 'and passes through part way').toBe(true)

  await page.getByTestId('place-close').click()
  await expect(place).toHaveCount(0)
  const going = (await frames()).filter((f) => f.leaving)
  expect(going.length, 'it is still there for some frames, on its way out').toBeGreaterThan(2)
  expect(going.some((f) => f.opacity > 0.1 && f.opacity < 0.9), 'fading, part way').toBe(true)
  // Gone when the fade ends (140ms), not at the 400ms it is given at most.
  expect(going[going.length - 1].t - going[0].t, 'how long it took to go, in ms').toBeLessThan(300)
  // The list is in reach under it.
  await expect(page.getByTestId('sheet-scroll')).not.toHaveAttribute('inert', '')
})
