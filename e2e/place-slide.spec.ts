import { expect, test, type Page } from '@playwright/test'
import { categoryWithListings, defaultCommunity, ready } from './helpers'

// On a phone a place slides in from the right when it's opened from its
// list, and Edit listing slides in the same way over its place; going back
// by the screen's own ‹, the screen underneath slides back in from the
// left (the owner, Dec 29: these "just appear"; "i'd love to do this too").
//
// Going in, the slide is the browser's own page transition (React's
// <ViewTransition>), as a category's from the home is, since Dec 30: the
// animation runs on the transition's picture of the screen, not on the
// screen. Going back can't be (the browser's Back is drawn at once,
// outside any transition), so the screen underneath takes a class for as
// long as its slide plays, as the home does (backReveal.ts). Read in the
// page, frame by frame: which picture or screen is sliding, and from or to
// which side.

async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { slides: string[] }
    w.slides = []
    const look = () => {
      for (const a of document.getAnimations()) {
        if ((a as CSSAnimation).animationName !== 'slide') continue
        const effect = a.effect as KeyframeEffect | null
        const pseudo = effect?.pseudoElement ?? ''
        let seen: string | null = null
        if (pseudo.startsWith('::view-transition-')) {
          // Where the slide starts from, or (played in reverse) ends.
          const x = parseFloat(String(effect!.getKeyframes()[0]?.translate ?? '0')) || 0
          const side = x > 0 ? 'right' : x < 0 ? 'left' : 'middle'
          seen = pseudo.startsWith('::view-transition-new') ? `the arriving screen from the ${side}` : `the leaving screen to the ${side}`
        } else {
          const el = effect?.target as HTMLElement | null
          const id = el?.getAttribute('data-testid')
          if (!el || !id) continue
          // "37.5%" or "141px" along, or "none": only its side matters.
          const x = parseFloat(getComputedStyle(el).translate) || 0
          if (x !== 0) seen = `${id} from the ${x > 0 ? 'right' : 'left'}`
        }
        if (seen && !w.slides.includes(seen)) w.slides.push(seen)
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
const still = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'slide').length), 'the slide has ended').toBe(0)

test('a place slides in from its list and the list slides back; Edit listing slides in and the place slides back', { tag: '@mobile' }, async ({ page, request }) => {
  await watch(page)
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await slid(page)

  // Once the row has come alive (a touch on it starts loading its place):
  // a tap sooner is a plain link's, a whole new page, which nothing slides.
  const row = page.getByRole('link', { name: /^Show details for / }).filter({ visible: true }).first()
  await expect(async () => {
    await row.dispatchEvent('pointerdown', { bubbles: true })
    await expect(row).toHaveAttribute('data-intent', '', { timeout: 500 })
  }).toPass()
  await row.click()
  const listing = page.getByTestId('listing-page')
  await expect(listing).toBeVisible()
  await expect.poll(() => slid(page), 'into a place').toContain('the arriving screen from the right')
  await still(page)
  // Nothing of the slide is left on the place once it has played: a
  // transform (or the transition's own name) left on it would make it the
  // box that anything fixed inside it is measured from.
  const slide = page.getByTestId('place-slide')
  expect(await slide.evaluate((el) => `${getComputedStyle(el).translate} ${getComputedStyle(el).viewTransitionName}`)).toBe('none none')

  const edit = listing.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).first()
  await edit.scrollIntoViewIfNeeded()
  await edit.click()
  await expect.poll(() => slid(page), 'into Edit listing').toContain('the arriving screen from the right')
  await still(page)
  // Once it has ended nothing is left on that would hold the pinned Send
  // to the page instead of the screen (a transform does that to anything
  // fixed inside it).
  const send = page.getByTestId('page-foot')
  await expect(send).toBeVisible()
  expect(await send.evaluate((el) => Math.round(window.innerHeight - el.getBoundingClientRect().bottom)), 'Send at the foot of the screen').toBe(0)
  expect(await listing.evaluate((el) => getComputedStyle(el).translate)).toBe('none')

  await page.locator('header').filter({ visible: true }).getByRole('button').first().click()
  await expect.poll(() => slid(page), 'back to the place').toContain('place-view from the left')
  await still(page)
  await expect(page.getByTestId('place-view')).not.toHaveClass(/reveal-slide-back/)

  // The header's ‹ goes back by the browser's own Back here (the list is
  // the entry behind): the list slides back in from the left by its class,
  // which comes off once it has played. Left on, it plays again whenever
  // the list is shown again after being hidden, as a page kept alive
  // behind another is each time it's come back to (the owner, Dec 29, on
  // a second visit to a category: "the movement of search bar lags behind
  // the listings").
  await page.locator('header').filter({ visible: true }).getByRole('button').first().click()
  await expect(listing).toHaveCount(0)
  await expect.poll(() => slid(page), 'back to the list').toContain('list-under-place from the left')
  await still(page)
  const list = page.getByTestId('list-under-place')
  await expect(list).not.toHaveClass(/reveal-slide-back/)
  // The browser's own Back (its button, an iPhone's edge swipe, which has
  // already shown the move) slides nothing: only the site's own ‹ asks.
  await page.goForward()
  await expect(listing).toBeVisible()
  await slid(page)
  await page.goBack()
  await expect(listing).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await slid(page), 'the browser’s own Back').toEqual([])
  // Hidden and shown again, as it is behind another page: nothing slides.
  await slid(page)
  await list.evaluate((el) => {
    ;(el as HTMLElement).style.display = 'none'
    void (el as HTMLElement).offsetHeight
    ;(el as HTMLElement).style.display = ''
  })
  await page.waitForTimeout(300)
  expect(await slid(page), 'shown again later').toEqual([])
})

test('a place opened by its own link doesn’t slide in: there was no list to come from', { tag: '@mobile' }, async ({ page, request }) => {
  await watch(page)
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const first = (body.resources as { id: string }[])[0]
  // Its own address (what a reload of a place opened from the list is,
  // since Dec 30), and the older one that is sent on to it.
  for (const address of [`/${community}/${category.id}/${first.id}`, `/${community}/${category.id}?item=${first.id}`]) {
    await page.goto(address)
    await ready(page)
    await expect(page.getByTestId('listing-page')).toBeVisible()
    await page.waitForTimeout(700)
    expect(await slid(page), address).toEqual([])
  }
})

test('a computer’s place and editor don’t slide', { tag: '@desktop' }, async ({ page, request }) => {
  await watch(page)
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('link', { name: /^Show details for / }).filter({ visible: true }).first().click()
  await page.waitForTimeout(700)
  expect(await slid(page)).toEqual([])
})
