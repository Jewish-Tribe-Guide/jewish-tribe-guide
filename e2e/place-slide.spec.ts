import { expect, test, type Page } from '@playwright/test'
import { categoryWithListings, defaultCommunity, ready } from './helpers'

// On a phone a place slides in from the right when it's opened from its
// list, and the list slides back in from the left on Back; Edit listing
// slides in the same way, and the place slides back when it's left (the
// owner, Dec 29: these "just appear"; "i'd love to do this too"). None of
// them changes the page, so the slide is the screen's own. Read in the
// page, frame by frame: which screen is sliding, and from which side.

async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { slides: string[] }
    w.slides = []
    const look = () => {
      for (const a of document.getAnimations()) {
        if ((a as CSSAnimation).animationName !== 'slide') continue
        const el = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null
        const id = el?.getAttribute('data-testid')
        if (!el || !id) continue
        // "37.5%" or "141px" along, or "none": only its side matters.
        const x = parseFloat(getComputedStyle(el).translate) || 0
        const seen = `${id} from the ${x > 0 ? 'right' : x < 0 ? 'left' : 'middle'}`
        if (x !== 0 && !w.slides.includes(seen)) w.slides.push(seen)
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

  await page.getByRole('button', { name: /^Show details for / }).filter({ visible: true }).first().click()
  const listing = page.getByTestId('listing-page')
  await expect(listing).toBeVisible()
  await expect.poll(() => slid(page), 'into a place').toContain('listing-page from the right')
  await still(page)
  // Each slide comes off its screen once it has played. Left on, it
  // plays again whenever that screen is shown again after being hidden,
  // as a page kept alive behind another is each time it's come back to
  // (the owner, Dec 29, on a second visit to a category: "the movement of
  // search bar lags behind the listings").
  await expect(listing).not.toHaveClass(/slide-in-/)

  const edit = listing.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).first()
  await edit.scrollIntoViewIfNeeded()
  await edit.click()
  await expect.poll(() => slid(page), 'into Edit listing').toContain('place-editor from the right')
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
  await expect(page.getByTestId('place-view')).not.toHaveClass(/slide-in-/)

  await page.locator('header').filter({ visible: true }).getByRole('button').first().click()
  await expect(listing).toHaveCount(0)
  await expect.poll(() => slid(page), 'back to the list').toContain('list-under-place from the left')
  await still(page)
  const list = page.getByTestId('list-under-place')
  await expect(list).not.toHaveClass(/slide-in-/)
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
  // Its own address, and the list's address with the place named on it
  // (what a reload of a place opened from the list is).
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
  await page.getByRole('button', { name: /^Show details for / }).filter({ visible: true }).first().click()
  await page.waitForTimeout(700)
  expect(await slid(page)).toEqual([])
})
