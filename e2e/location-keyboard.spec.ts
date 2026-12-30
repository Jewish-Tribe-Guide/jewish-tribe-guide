import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// Set location on a phone, with the keyboard up (the owner, Dec 28: "When I
// search a location I can't scroll but my keyboard is definitely blocking
// some listings", beside a delivery app's address sheet whose list still
// scrolls). An iPhone's keyboard comes up OVER the page: the page keeps
// its height and only the visual viewport shrinks, so a list that fits the
// screen had nothing to scroll and its last rows sat under the keys.
//
// No test can raise a real keyboard. This stands in the one thing the
// keyboard changes, the visual viewport's height, and checks the real
// layout: with it up, the list can be scrolled until its last row is above
// the keys. The last word is the owner's phone.
//
// Dec 29: the sheet is the library's now, and the room is the library's
// to make (its keyboard handling, for the box being typed in), where the
// old sheet added a spacer of its own. So this asks what a visitor gets,
// not how: the box in use, the keys up, the last row reachable.
const KEYBOARD_PX = 340

test('Set location: with the keyboard up, the list scrolls its last row above the keys', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    // Three places used before, so the list runs under where the keys come.
    window.localStorage.setItem(
      'jpc:used-locations',
      JSON.stringify([
        { label: '12 Made-up St, Philadelphia, PA 19100, USA', lat: 39.95, lng: -75.16 },
        { label: '34 Invented Ave, Bala Cynwyd, PA 19004, USA', lat: 40.0, lng: -75.23 },
        { label: '56 Nowhere Ln, Cherry Hill, NJ 08003, USA', lat: 39.9, lng: -75.0 },
      ]),
    )
    // The visual viewport, as tall as the page until the "keyboard" comes up.
    const view = new EventTarget() as EventTarget & Record<string, unknown>
    let covered = 0
    Object.defineProperties(view, {
      height: { get: () => window.innerHeight - covered },
      width: { get: () => window.innerWidth },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      pageTop: { get: () => 0 },
      pageLeft: { get: () => 0 },
      scale: { get: () => 1 },
    })
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => view })
    ;(window as unknown as { raiseKeyboard: (px: number) => void }).raiseKeyboard = (px) => {
      covered = px
      view.dispatchEvent(new Event('resize'))
    }
  })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)

  await page.getByRole('button', { name: /set (your )?location/i }).filter({ visible: true }).first().click()
  const list = page.getByTestId('location-list')
  await expect(list).toBeVisible()
  await expect(page.getByTestId('location-used')).toHaveCount(3)

  const lastRowBottomAtEnd = () =>
    list.evaluate((el) => {
      const scroller = el.closest('.overflow-y-auto') as HTMLElement
      scroller.scrollTop = scroller.scrollHeight
      const rows = el.querySelectorAll('[data-testid="location-used"]')
      return { bottom: rows[rows.length - 1].getBoundingClientRect().bottom, screen: window.innerHeight }
    })

  // The list runs lower than the keys will reach: or this proves nothing.
  const before = await lastRowBottomAtEnd()
  expect(before.bottom, 'the last row is where the keyboard will be').toBeGreaterThan(before.screen - KEYBOARD_PX)

  // The keys come up for the box being typed in.
  await page.getByRole('dialog', { name: 'Set location' }).getByRole('combobox').or(page.getByRole('dialog', { name: 'Set location' }).getByRole('searchbox')).or(page.getByRole('dialog', { name: 'Set location' }).getByRole('textbox')).first().focus()
  const room = () => list.evaluate((el) => {
    const scroller = el.closest('.overflow-y-auto') as HTMLElement
    return scroller.scrollHeight - scroller.clientHeight
  })
  const roomBefore = await room()
  await page.evaluate((px) => (window as unknown as { raiseKeyboard: (px: number) => void }).raiseKeyboard(px), KEYBOARD_PX)
  await expect.poll(async () => (await lastRowBottomAtEnd()).bottom).toBeLessThanOrEqual(before.screen - KEYBOARD_PX)

  // The keyboard gone, so is the room made for it.
  await page.evaluate(() => (window as unknown as { raiseKeyboard: (px: number) => void }).raiseKeyboard(0))
  await expect.poll(room).toBeLessThanOrEqual(roomBefore + 1)
})
