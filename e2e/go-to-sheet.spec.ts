import { expect, test } from '@playwright/test'
import { defaultCommunity, minyanimCategory, needs, ready } from './helpers'

// Go to, on a phone (Dec 16, the user: "pulling it up the first time looks
// a bit glitchy", and "it's part of that halfway screen that goes full up
// but the whole thing only takes up the half").
//
// The first open: on the dev server the first tap slid the sheet up,
// threw it away and slid a new one up half a second later (the sheet's
// entry, the page's first navigation, redrew the category below its
// heading). A built site draws it once; the count below holds it there.
// And it was the draggable list sheet, which pulls up to the whole screen
// over nothing; now it is as high as its content, and only pulls down.
test('Go to opens once, as high as what it holds, and does not pull up', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  const from = page.getByTestId('minyanim-from').filter({ visible: true })
  await expect(from).toBeVisible()

  // At once, as a visitor would: the first tap is the one that redrew.
  await from.evaluate((btn) => {
    const w = window as unknown as { sheetMounts: number }
    w.sheetMounts = 0
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes)
          if (n instanceof Element && (n.matches('[role=dialog]') || n.querySelector('[role=dialog]'))) w.sheetMounts++
    }).observe(document.body, { childList: true, subtree: true })
    ;(btn as HTMLElement).click()
  })
  const sheet = page.getByRole('dialog', { name: 'Go to' })
  await expect(sheet).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe('goto')
  // Past when the redraw came (about half a second in).
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => (window as unknown as { sheetMounts: number }).sheetMounts), 'the sheet was drawn once').toBe(1)

  // As high as what it holds: its last thing (Go) ends at its foot, with
  // the room a phone's home bar takes below it, and nothing to pull up.
  const box = (await sheet.boundingBox())!
  const go = (await page.getByTestId('go-to-go').filter({ visible: true }).boundingBox())!
  const viewport = page.viewportSize()!
  expect(Math.round(box.y + box.height), 'the sheet sits on the bottom').toBe(viewport.height)
  expect(box.y + box.height - (go.y + go.height), 'room under Go').toBeGreaterThanOrEqual(16)
  expect(box.y + box.height - (go.y + go.height), 'no empty space under Go').toBeLessThanOrEqual(40)
  await expect(sheet.getByRole('button', { name: 'Drag to resize' })).toHaveCount(0)
})
