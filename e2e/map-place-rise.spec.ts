import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// A place rises from the foot of the Map's sheet over the list, and goes
// back down on ✕ (the owner, Dec 30, of Google Maps: "it slides up when
// you click a place within the bottom sheet. Should we do that?"). Until
// then it cross-faded in and out (Dec 29), and before that the two swapped
// in one frame ("it might pop up instead of transition"). Read frame by
// frame in the page: how far below its place the place is drawn, whether
// it is see-through, and whether it is on its way out. A pin on the map
// opens a place by the same call as a row does (the sheet's selectPoint),
// so it is the same motion; a pin can't be tapped here (Google refuses the
// Maps key on localhost).
test('a place rises over the Map’s list and goes back down, and is gone soon after', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    type Frame = { t: number; down: number; opacity: number; leaving: boolean }
    const w = window as unknown as { frames: Frame[] }
    w.frames = []
    const look = () => {
      const place = document.querySelector('[data-testid="place-scroll"]') as HTMLElement | null
      if (place) {
        // How far down it is drawn from where it rests, as a share of its height.
        const down = (place.getBoundingClientRect().top - place.parentElement!.getBoundingClientRect().top) / Math.max(1, place.offsetHeight)
        w.frames.push({ t: Math.round(performance.now()), down, opacity: Number(getComputedStyle(place).opacity), leaving: place.hasAttribute('data-leaving') })
      }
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
  const frames = () =>
    page.evaluate(() => {
      const w = window as unknown as { frames: { t: number; down: number; opacity: number; leaving: boolean }[] }
      const f = w.frames.slice()
      w.frames.length = 0
      return f
    })
  await expect.poll(() => place.evaluate((el) => getComputedStyle(el).transform), 'it comes to rest with nothing left on it').toBe('none')
  const coming = await frames()
  expect(coming[0].down, 'it starts well below its place').toBeGreaterThan(0.5)
  expect(coming.some((f) => f.down > 0.05 && f.down < 0.5), 'and passes through part way').toBe(true)
  expect(coming[coming.length - 1].down, 'to where it rests').toBeCloseTo(0, 2)
  expect(coming.every((f) => f.opacity === 1), 'solid all the way: one motion, no fade').toBe(true)
  // It never shows below the sheet: what holds it clips it.
  expect(await place.evaluate((el) => getComputedStyle(el.parentElement!).overflowY)).toBe('hidden')

  await page.getByTestId('place-close').click()
  await expect(place).toHaveCount(0)
  const going = (await frames()).filter((f) => f.leaving)
  expect(going.length, 'it is still there for some frames, on its way out').toBeGreaterThan(2)
  expect(going.some((f) => f.down > 0.1 && f.down < 0.9), 'going down, part way').toBe(true)
  expect(going[going.length - 1].down, 'and further down as it goes').toBeGreaterThan(going[0].down)
  // Gone when its motion ends (350ms), not at the 600ms it is given at most.
  expect(going[going.length - 1].t - going[0].t, 'how long it took to go, in ms').toBeLessThan(500)
  // The list is in reach under it.
  await expect(page.getByTestId('sheet-scroll')).not.toHaveAttribute('inert', '')
})
