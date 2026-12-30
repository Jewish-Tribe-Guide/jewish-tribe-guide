import { expect, test, type Page } from '@playwright/test'
import { categories, defaultCommunity, ready } from './helpers'
import { onDay } from './fixedDays'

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

// Right now's rows change with the hour and the day (at night its first
// row was a page that isn't a category's list, and this failed), so the
// page is given a Tuesday at midday, and the row or tile is one that
// opens a category's own list.
test.use({ serviceWorkers: 'block' })

for (const from of ['a tile', 'a Right now row'] as const) {
  test(`a category opened from ${from} slides in on a phone, and the home slides back in on Back`, { tag: '@mobile' }, async ({ page, request }) => {
    await watch(page)
    await onDay(page, 'tuesday')
    const community = await defaultCommunity(page)
    const lists = new Set((await categories(request, community)).map((c) => `/${community}/${c.id}`))
    await page.goto(`/${community}`)
    await ready(page)
    const home = new URL(page.url()).pathname
    await slid(page)

    const links = from === 'a tile' ? page.locator('a:has([data-testid="tile-name"])') : page.getByTestId('right-now-row')
    await expect(links.first()).toBeVisible()
    // Once the page has come alive: a tile loads its page on a touch and
    // says so (IntentLink), which it can't before then. A tap sooner is a
    // plain link's, which nothing can slide; under a full run's load the
    // tap sometimes came that soon.
    const tile = page.locator('a:has([data-testid="tile-name"])').filter({ visible: true }).first()
    await expect(async () => {
      await tile.hover()
      await expect(tile).toHaveAttribute('data-intent', '', { timeout: 500 })
    }).toPass()
    const at = await links.evaluateAll((els, wanted) => els.findIndex((a) => (a as HTMLElement).offsetParent !== null && wanted.includes(new URL((a as HTMLAnchorElement).href).pathname)), [...lists])
    expect(at, `${from} that opens a category's list`).toBeGreaterThanOrEqual(0)
    await links.nth(at).click()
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
