import { expect, test, type Page } from '@playwright/test'
import { defaultCommunitySlug, listingWithFullActions, ready } from './helpers'

// Tapping home's search box on a phone: the box glides up to the search
// screen's, as an iPhone's search does, rather than the screen appearing
// on top of it (the user, Dec 15). The box has the focus from the tap, so
// the keyboard still comes up. Positional, so it's checked here, not in
// jsdom. What it can't check: an iPhone's keyboard (on the preview).

/** Where the screen's box is on each of its first frames. */
async function framesAfterTap(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[][] }
    w.__frames = []
    const watch = new MutationObserver(() => {
      const input = document.querySelector('[data-testid="search-screen-box"] input')
      if (!input) return
      watch.disconnect()
      const tick = () => {
        const r = input.getBoundingClientRect()
        w.__frames.push([r.left, r.top, r.width])
        if (w.__frames.length < 40) requestAnimationFrame(tick)
      }
      tick()
    })
    watch.observe(document.body, { childList: true, subtree: true })
  })
  const home = page.getByRole('textbox', { name: 'Search resources' }).filter({ visible: true }).first()
  const from = (await home.boundingBox())!
  await home.click()
  await expect(page.getByTestId('search-screen')).toBeVisible()
  await expect(page.getByTestId('search-screen-box').getByRole('textbox')).toBeFocused()
  await page.waitForFunction(() => (window as unknown as { __frames: number[][] }).__frames.length >= 40)
  const frames = await page.evaluate(() => (window as unknown as { __frames: number[][] }).__frames)
  return { from, frames }
}

test('home: the search box glides up from where it was tapped', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}`)
  await ready(page)
  const { from, frames } = await framesAfterTap(page)
  const [first] = frames
  const last = frames[frames.length - 1]!
  // Starts where home's box was, as wide.
  expect(Math.abs(first![1]! - from.y)).toBeLessThan(4)
  expect(Math.abs(first![2]! - from.width)).toBeLessThan(4)
  // Ends higher, and passes through the space between: a glide, not a jump.
  expect(last[1]!).toBeLessThan(from.y - 40)
  const between = frames.filter(([, top]) => top! < from.y - 10 && top! > last[1]! + 10)
  expect(between.length).toBeGreaterThan(2)
})

test('home: no glide when the phone asks for less motion', { tag: '@mobile' }, async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}`)
  await ready(page)
  const { from, frames } = await framesAfterTap(page)
  // At its place from the first frame.
  expect(new Set(frames.map(([, top]) => Math.round(top!))).size).toBe(1)
  expect(frames[0]![1]!).toBeLessThan(from.y - 40)
})

// Back from a place opened from search, the search is simply there, as
// WhatsApp's is (the user, Dec 15): the glide is for the tap that opened
// it, and it played again on the way back.
test('home: back to the search from a place, the box doesn’t glide again', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const { item } = await listingWithFullActions(request, community)
  await page.goto(`/${community}`)
  await ready(page)
  await framesAfterTap(page)
  await page.getByTestId('search-screen-box').getByRole('textbox').fill(item.name)
  await page.getByTestId('search-screen-row').first().click()
  await expect(page.getByTestId('search-screen')).toBeHidden()

  // Every frame from the Back on: where the box is and how faded the rows.
  await page.evaluate(() => {
    const w = window as unknown as { __back: number[][] }
    w.__back = []
    const tick = () => {
      const input = document.querySelector('[data-testid="search-screen-box"] input')
      const body = document.querySelector('[data-testid="search-screen-body"]')
      if (input && body && input.getBoundingClientRect().width > 0) {
        w.__back.push([input.getBoundingClientRect().top, Number(getComputedStyle(body).opacity)])
      }
      if (w.__back.length < 30) requestAnimationFrame(tick)
    }
    tick()
  })
  await page.goBack()
  await expect(page.getByTestId('search-screen')).toBeVisible()
  await page.waitForFunction(() => (window as unknown as { __back: number[][] }).__back.length >= 30)
  const frames = await page.evaluate(() => (window as unknown as { __back: number[][] }).__back)
  const last = frames[frames.length - 1]!
  for (const [top, opacity] of frames) {
    expect(Math.abs(top! - last[0]!), 'the box is in its place from the first frame').toBeLessThan(1)
    expect(opacity, 'the rows are there, not fading in').toBe(1)
  }
})
