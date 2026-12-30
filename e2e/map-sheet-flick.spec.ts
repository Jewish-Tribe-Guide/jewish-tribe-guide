import { expect, test, type Page } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The Map's sheet has three stops: lowered, part way, all the way up. A
// flick moves it one stop and never past the middle one; a slow drag lands
// on the nearest stop. Measured Dec 30 on a phone-sized Chrome with real
// touches: left to itself the library lands a let-go sheet on the stop
// nearest where the finger left it plus 300px for each px/ms of its speed,
// so a quick flick down from all the way up went to the lowest stop, past
// part way. With the library's own `snapToSequentialPoints` it stops part
// way. Real touches, through the browser's own input (CDP): a mouse drag
// doesn't move the sheet as a finger does.

const sheet = (page: Page) => page.getByTestId('map-sheet')
const level = (page: Page) => sheet(page).getAttribute('data-level')
const rested = (page: Page) => expect.poll(() => sheet(page).evaluate((el) => el.getAnimations().length), 'it has come to rest').toBe(0)

async function drag(page: Page, by: number, { steps, gapMs }: { steps: number; gapMs: number }) {
  const cdp = await page.context().newCDPSession(page)
  const box = (await sheet(page).boundingBox())!
  const x = Math.round(box.x + box.width / 2)
  // On the handle, at the sheet's top.
  const y = Math.round(box.y + 14)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y + (by * i) / steps) }] })
    if (gapMs) await page.waitForTimeout(gapMs)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

// 300px in about a tenth of a second: six times the library's flick speed
// (0.5 px/ms), and each move a frame apart so none is dropped. It was
// 220px in 40ms; with the machine busy the browser took some of those for
// nothing at all, and the sheet stayed where it was (4 of 16 runs under
// five workers, Dec 30).
const FLICK = { steps: 8, gapMs: 12 }

async function openAt(page: Page, want: '1' | '2') {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await expect(sheet(page)).toBeVisible()
  const handle = sheet(page).getByRole('button', { name: /nearby list/ })
  // A tap on the handle steps it up one stop.
  await handle.click()
  await expect.poll(() => level(page)).toBe('1')
  if (want === '2') {
    await rested(page)
    await handle.click()
    await expect.poll(() => level(page)).toBe('2')
  }
  await rested(page)
}

test('a quick flick down from all the way up stops part way, not at the bottom', { tag: '@mobile' }, async ({ page }) => {
  await openAt(page, '2')
  await drag(page, 300, FLICK)
  await rested(page)
  await expect.poll(() => level(page), 'one stop down').toBe('1')
})

test('a quick flick up from the bottom stops part way, not all the way up', { tag: '@mobile' }, async ({ page }) => {
  await openAt(page, '1')
  await drag(page, 300, FLICK)
  await rested(page)
  await expect.poll(() => level(page), 'down one stop, to the bottom').toBe('0')
  await drag(page, -300, FLICK)
  await rested(page)
  await expect.poll(() => level(page), 'one stop up').toBe('1')
})

test('a slow drag lands on the nearest stop', { tag: '@mobile' }, async ({ page }) => {
  await openAt(page, '1')
  // A little way, slowly: back where it was.
  await drag(page, 50, { steps: 12, gapMs: 40 })
  await rested(page)
  expect(await level(page), 'a short pull down returns part way').toBe('1')
  // Most of the way up, slowly: all the way up is the nearest.
  const box = (await sheet(page).boundingBox())!
  await drag(page, -Math.round(box.y - 90), { steps: 16, gapMs: 40 })
  await rested(page)
  expect(await level(page), 'pulled most of the way up, it goes up').toBe('2')
  // And most of the way to the bottom from there, slowly, in one pull:
  // the nearest stop is the bottom, two stops away.
  const full = (await sheet(page).boundingBox())!
  const viewport = page.viewportSize()!
  await drag(page, Math.round(viewport.height - full.y - 200), { steps: 20, gapMs: 40 })
  await rested(page)
  expect(await level(page), 'a long slow pull can pass the middle').toBe('0')
})
