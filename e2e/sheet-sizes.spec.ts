import { expect, test } from '@playwright/test'
import { categoryWithHoursField, categoryWithListings, defaultCommunity, ready } from './helpers'

// The site's sheet at half (docs/one-sheet-plan.md), on Edit listing, a
// half sheet with boxes to type in.
//
// Dec 29, caught by a photograph, not a test: "half" was measured from the
// sheet's own height, so a sheet holding little sat well under half. Half
// is half the screen whatever it holds, and a tap in a box takes it to
// full, where the keyboard leaves it room.
test('a half sheet opens at half whatever it holds, and a tap in a box takes it to full', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const first = (body.resources as { id: string }[])[0]
  await page.goto(`/${community}/${category.id}?form=edit&item=${first.id}`)
  await ready(page)
  const sheet = page.locator('[role="dialog"][data-sheet="half"]')
  await expect(sheet).toBeVisible()
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come to rest').toBe(0)
  await settled()
  const viewport = page.viewportSize()!
  expect(Math.abs((await sheet.boundingBox())!.y - viewport.height / 2), 'it opens at half').toBeLessThanOrEqual(2)
  // The shape of the fault: a sheet as tall as what it holds, resting low.
  expect((await sheet.boundingBox())!.height, 'and is a whole sheet, not only as tall as what it holds').toBeGreaterThan(viewport.height * 0.8)

  // A row of the editor opens a box to type in.
  const box = sheet.locator('input:not([tabindex="-1"]):not([type="checkbox"]):not([type="radio"]), textarea').filter({ visible: true }).first()
  if (!(await box.count())) await sheet.getByRole('button').filter({ hasText: /Name|Address|Phone|Website/ }).first().click()
  await expect(box).toBeVisible()
  await box.click()
  await settled()
  expect((await sheet.boundingBox())!.y, 'a tap in the box takes it to full').toBeLessThan(80)
  await expect(sheet).toBeVisible()
})

// A half sheet is pulled up before it scrolls, as an iPhone's is (the
// owner, Dec 29: the old sheet did, and the new one scrolled in place at
// half). At half nothing in it scrolls, so a finger on what it holds lifts
// the sheet; at full that scrolls, and a pull down from its top lowers the
// sheet again. On Edit listing: Filters, where this was first checked, is
// as tall as what it holds now.
test('a swipe up on a half sheet’s content lifts the sheet; it scrolls only once full', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const first = (body.resources as { id: string }[])[0]
  await page.goto(`/${community}/${category.id}?form=edit&item=${first.id}`)
  await ready(page)
  const sheet = page.locator('[role="dialog"][data-sheet="half"]')
  await expect(sheet).toBeVisible()
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come to rest').toBe(0)
  await settled()
  const scroller = () => sheet.locator('[data-sheet-body]').evaluate((s) => ({ overflow: getComputedStyle(s).overflowY, top: s.scrollTop }))
  const viewport = page.viewportSize()!
  const halfTop = (await sheet.boundingBox())!.y
  expect(Math.abs(halfTop - viewport.height / 2), 'it opens at half').toBeLessThanOrEqual(2)
  expect((await scroller()).overflow, 'nothing scrolls at half').toBe('hidden')

  const cdp = await page.context().newCDPSession(page)
  const drag = async (fromY: number, by: number) => {
    const x = Math.round(viewport.width - 12)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY }] })
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(fromY + (by * i) / 12) }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }

  // A finger on what it holds, up 260px.
  await drag(Math.round(halfTop + 200), -260)
  await settled()
  const fullTop = (await sheet.boundingBox())!.y
  expect(fullTop, 'the sheet went up to full').toBeLessThan(80)
  expect((await scroller()).top, 'and what it holds did not scroll on the way').toBe(0)
  expect((await scroller()).overflow, 'at full it scrolls').toBe('auto')

  // Down from the top of what it holds: the sheet lowers to half, still open.
  await drag(Math.round(fullTop + 240), 260)
  await settled()
  await expect(sheet).toBeVisible()
  expect(Math.abs((await sheet.boundingBox())!.y - viewport.height / 2), 'back at half').toBeLessThanOrEqual(2)
})

// Send is in the sheet's foot on both editors, under what scrolls (the
// owner, Dec 29: "the blue button not showing, like only showing on
// scroll"). It ended the form, so it was off the screen until scrolled to.
test('Edit listing: Send is in the sheet’s foot, on screen without scrolling', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithListings(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`)).json()
  const first = (body.resources as { id: string }[])[0]
  await page.goto(`/${community}/${category.id}?form=edit&item=${first.id}`)
  await ready(page)
  const sheet = page.locator('[role="dialog"][data-sheet="half"]')
  await expect(sheet).toBeVisible()
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come to rest').toBe(0)
  const send = sheet.locator('[data-sheet-foot] button').filter({ visible: true }).first()
  await expect(send).toBeVisible()
  const at = await send.evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, inBody: !!el.closest('[data-sheet-body]'), screen: window.innerHeight }))
  expect(at.inBody, 'outside what scrolls').toBe(false)
  expect(at.bottom, 'on the screen at half').toBeLessThanOrEqual(at.screen)
  // And nowhere else: not a second one at the end of the form.
  await expect(sheet.locator('[data-sheet-body] button').filter({ hasText: /^(Send|No changes yet)/ })).toHaveCount(0)
})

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
