import { expect, test } from '@playwright/test'
import { categoryWithHoursField, defaultCommunity, ready } from './helpers'

// The site's sheets, by what a finger does to them (docs/one-sheet-plan.md).
//
// Three tests stood here until Dec 30, of a half sheet with boxes to type
// in: it opens at half the screen whatever it holds, a tap in a box takes
// it to full, a swipe lifts it before it scrolls, and its Send is in its
// foot. Their only example was the second Edit listing, the half sheet a
// link opened over a place, which is gone: such a link goes to the place's
// own editor now (e2e/edit-link.spec.ts). No screen has a half sheet with
// boxes any more, so the sheet's handling of one (Sheet.tsx, `size="half"`)
// has nothing to be tested on; the tracker says so.

// Every sheet has the handle at its top and pulls down by what it holds
// (the owner, Dec 29: "some sheets have that bar at the top and some
// don't. some have it that you scroll to top more it pulls down and some
// don't"). The ones as tall as what they hold had no handle and pulled
// only by their header. On Filters, one of those.
test('a sheet as tall as what it holds has the handle, and a pull down on what it holds closes it', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  // A category of places with hours has filters (Open now).
  const { category } = await categoryWithHoursField(request, community)
  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await page.getByRole('button', { name: /^Filters/ }).filter({ visible: true }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Filters' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('data-sheet', 'content')
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come to rest').toBe(0)
  // The handle: the first thing in it, a short bar in the middle.
  const bar = await sheet.evaluate((el) => {
    const h = el.firstElementChild?.querySelector('span') as HTMLElement | null
    const r = h?.getBoundingClientRect()
    return r ? { w: r.width, h: r.height, mid: Math.abs(r.left + r.width / 2 - window.innerWidth / 2) } : null
  })
  expect(bar, 'a handle at its top').not.toBeNull()
  expect(bar!.w).toBeGreaterThan(20)
  expect(bar!.h).toBeLessThanOrEqual(6)
  expect(bar!.mid).toBeLessThanOrEqual(2)

  // A finger on what it holds, down 300px.
  const body = (await sheet.locator('[data-sheet-body]').boundingBox())!
  const x = Math.round(page.viewportSize()!.width - 12)
  const y = Math.round(body.y + 30)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 25 }] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
})
