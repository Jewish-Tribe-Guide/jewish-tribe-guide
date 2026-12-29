import { expect, test } from '@playwright/test'
import { defaultCommunity, ready } from './helpers'

// The part of the Map's sheet below the screen is not room to scroll
// into. Lowered, its rows are down there, and bringing one into view (a
// keyboard's Tab, a script, a test's click) had the browser scroll the
// map's own box: the sheet jumped up 215px and left a blank band under
// it (Dec 29, seen in a photograph). A finger can't do it; this can.
test('bringing a row of the lowered Map sheet into view moves nothing', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  await expect(sheet).toHaveAttribute('data-level', '0')
  const before = await sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  const after = await sheet.evaluate((el) => {
    const moved: string[] = []
    for (let at: Element | null = el; at; at = at.parentElement) if (at.scrollTop) moved.push(`${at.tagName} ${at.scrollTop}`)
    return { top: Math.round(el.getBoundingClientRect().top), moved, page: window.scrollY }
  })
  expect(after, 'the sheet where it was, nothing scrolled').toEqual({ top: before, moved: [], page: 0 })
})
