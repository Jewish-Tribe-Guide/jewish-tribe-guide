import { expect, test, type Page } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// A category slides in from the right when it's opened from the home on a
// phone, and the home slides back in on Back, as an app's screens do. It
// was built Sep 9 and stopped running in October, when the home's cards
// that asked for it were replaced; no test watched it, so nobody knew
// until the owner looked for it on Dec 29 ("Just see it appear"). This
// watches the animations themselves, frame by frame, in the page.

async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { slides: string[] }
    w.slides = []
    const look = () => {
      for (const a of document.getAnimations()) {
        if ((a as CSSAnimation).animationName !== 'slide') continue
        const effect = a.effect as KeyframeEffect | null
        const where = effect?.pseudoElement?.startsWith('::view-transition-new') ? 'the new page' : (effect?.target as Element | null)?.matches?.('main.reveal-slide-back') ? 'the home, back' : null
        if (where && !w.slides.includes(where)) w.slides.push(where)
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
}
const slid = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { slides: string[] }
    const seen = w.slides.slice()
    w.slides.length = 0
    return seen
  })

for (const from of ['a tile', 'a Right now row'] as const) {
  test(`a category opened from ${from} slides in on a phone, and the home slides back in on Back`, { tag: '@mobile' }, async ({ page }) => {
    await watch(page)
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    const home = new URL(page.url()).pathname
    await slid(page)

    await (from === 'a tile' ? page.getByTestId('tile-name') : page.getByTestId('right-now-row')).filter({ visible: true }).first().click()
    await expect.poll(() => new URL(page.url()).pathname).not.toBe(home)
    await expect.poll(() => slid(page), 'going in').toContain('the new page')

    await page.locator('header').filter({ visible: true }).getByRole('button').first().click()
    await expect.poll(() => new URL(page.url()).pathname).toBe(home)
    await expect.poll(() => slid(page), 'coming back').toContain('the home, back')
  })
}

test('a computer’s pages don’t slide', { tag: '@desktop' }, async ({ page }) => {
  await watch(page)
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  const home = new URL(page.url()).pathname
  await page.getByTestId('right-now-row').filter({ visible: true }).first().click()
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(home)
  await page.waitForTimeout(700)
  expect(await slid(page)).toEqual([])
})
