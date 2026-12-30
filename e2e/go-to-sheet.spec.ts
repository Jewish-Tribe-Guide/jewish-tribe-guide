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
    // Each sheet that comes into the page, counted once however it's
    // added: the sheet's library adds a box to the page and the sheet in
    // it in the same step, which counting additions took for two (Dec 28).
    const w = window as unknown as { sheetMounts: number }
    w.sheetMounts = 0
    const seen = new Set<Element>()
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes) {
          if (!(n instanceof Element)) continue
          for (const d of [...(n.matches('[role=dialog]') ? [n] : []), ...n.querySelectorAll('[role=dialog]')]) seen.add(d)
          w.sheetMounts = seen.size
        }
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

// Dec 28 (docs/one-sheet-plan.md): the old sheets set React state on every
// finger movement, so the sheet and all it held rendered again each time:
// measured, half of every second while dragging, and 32 frames a second on
// a slowed-down phone. The sheet is moved by the browser now and React
// hears only where it landed. Counted, never timed: how many times React
// committed while a finger dragged it, and that it followed the finger.
test('dragging Go to’s sheet follows the finger and renders nothing', { tag: '@mobile' }, async ({ page, request }) => {
  // React reports each commit to this hook when it's there before React is.
  await page.addInitScript(() => {
    const w = window as unknown as { reactCommits: number; __REACT_DEVTOOLS_GLOBAL_HOOK__: unknown }
    w.reactCommits = 0
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberRoot: () => void w.reactCommits++, onCommitFiberUnmount: () => {}, onPostCommitFiberRoot: () => {}, checkDCE: () => {} }
  })
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')
  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  await page.getByTestId('minyanim-from').filter({ visible: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Go to' })
  await expect(sheet).toBeVisible()
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'it has come up').toBe(0)
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => (window as unknown as { reactCommits: number }).reactCommits), 'the count is running').toBeGreaterThan(0)

  // A finger on its title, down 80px in ten steps, held there.
  const title = (await sheet.getByRole('heading', { name: 'Go to' }).boundingBox())!
  const top = (await sheet.boundingBox())!.y
  const x = Math.round(title.x + title.width / 2)
  const y = Math.round(title.y + title.height / 2)
  const cdp = await page.context().newCDPSession(page)
  const before = await page.evaluate(() => (window as unknown as { reactCommits: number }).reactCommits)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 8 }] })
    await page.waitForTimeout(16)
  }
  const moved = (await sheet.boundingBox())!.y - top
  const during = (await page.evaluate(() => (window as unknown as { reactCommits: number }).reactCommits)) - before
  // Back up to where it started and let go, so it stays open.
  for (let i = 9; i >= 0; i--) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 8 }] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

  expect(moved, 'the sheet followed the finger down').toBeGreaterThanOrEqual(60)
  // One for the drag starting is allowed; ten movements are not ten renders.
  expect(during, 'React committed while the finger moved').toBeLessThanOrEqual(2)
  await expect(sheet).toBeVisible()
})
