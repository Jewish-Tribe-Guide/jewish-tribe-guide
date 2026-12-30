import { expect, test } from '@playwright/test'
import { defaultCommunity, ready, needs } from './helpers'

// The browser's Back on the Map page (Nov 18, items 5 and 6 of the public
// review). A computer's Back with a place open left the map and its search
// altogether; a phone reloaded with a place open needed Back pressed twice
// to close it, the reload adding a second entry for the same place.

test('computer: Back closes the place open in the sidebar and stays on the map', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const show = page.getByRole('button', { name: 'Show sidebar' })
  const list = page.getByTestId('sidebar-scroll')
  // One or the other, before the one-shot look at which (CI looked too
  // soon, saw neither and never opened the sidebar, Nov 18).
  await expect(show.or(list.getByTestId('nearby-name').first())).toBeVisible()
  if (await show.isVisible()) await show.click()
  await list.getByTestId('nearby-name').first().click()
  const back = page.getByRole('button', { name: 'Back to results' }).filter({ visible: true })
  await expect(back).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('place')).not.toBeNull()

  await page.goBack()
  await expect(back).toHaveCount(0)
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
  expect(new URL(page.url()).searchParams.get('place')).toBeNull()

  // Closed on the screen, it takes its entry back: Back again leaves.
  await page.goForward()
  await expect(back).toBeVisible()
  await back.click()
  await expect(back).toHaveCount(0)
  await page.goBack()
  await expect.poll(() => new URL(page.url()).pathname).not.toBe(`/${community}/map`)
})

test('phone: after a reload with a place open, one Back closes it', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  const list = page.getByTestId('sheet-scroll')
  await list.getByTestId('nearby-name').first().click()
  const backToList = page.getByTestId('map-listing')
  await expect(backToList).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('place')).not.toBeNull()

  await page.reload()
  await ready(page)
  await expect(backToList).toBeVisible()

  await page.goBack()
  await expect(backToList).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
})

// Nov 19: a place's editor is an address of its own (?editing=<id>~listing,
// useEditorInAddress), so Back is the place, Forward the editor again, and
// a reload comes back to it. Opens nothing that writes.
const editingIn = (url: string) => new URL(url).searchParams.get('editing')

test('computer: the place’s editor in the sidebar is an address of its own', { tag: '@desktop' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const show = page.getByRole('button', { name: 'Show sidebar' })
  const list = page.getByTestId('sidebar-scroll')
  await expect(show.or(list.getByTestId('nearby-name').first())).toBeVisible()
  if (await show.isVisible()) await show.click()
  await list.getByTestId('nearby-name').first().click()
  const toResults = page.getByRole('button', { name: 'Back to results' }).filter({ visible: true })
  await expect(toResults).toBeVisible()
  const edit = page.getByRole('button', { name: 'Edit listing' }).filter({ visible: true })
  needs((await edit.count()) > 0, 'the first place can’t be edited')
  const place = new URL(page.url()).searchParams.get('place')
  const editor = page.getByTestId('editor-list')

  await edit.click()
  await expect(editor).toBeVisible()
  // The editor's step carries the place's id; `?place=` says its name (Dec 30).
  expect(place).toMatch(/^[a-z0-9-]+$/)
  await expect.poll(() => editingIn(page.url())).toMatch(/^[0-9a-f-]{36}~listing$/)

  await page.goBack()
  await expect(editor).toHaveCount(0)
  await expect(edit).toBeVisible()
  expect(new URL(page.url()).searchParams.get('place')).toBe(place)
  await page.goForward()
  await expect(editor).toBeVisible()

  await page.reload()
  await ready(page)
  await expect(editor).toBeVisible()
  await page.goBack()
  await expect(editor).toHaveCount(0)
  await expect(edit).toBeVisible()
  expect(editingIn(page.url())).toBeNull()
})

test('phone: the place’s editor in the sheet is an address of its own, through a reload', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().click()
  const backToList = page.getByTestId('map-listing')
  await expect(backToList).toBeVisible()
  const edit = page.getByRole('button', { name: 'Edit listing' }).filter({ visible: true })
  needs((await edit.count()) > 0, 'the first place can’t be edited')
  const place = new URL(page.url()).searchParams.get('place')
  const editor = page.getByTestId('editor-list')

  await edit.click()
  await expect(editor).toBeVisible()
  // The editor's step carries the place's id; `?place=` says its name (Dec 30).
  expect(place).toMatch(/^[a-z0-9-]+$/)
  await expect.poll(() => editingIn(page.url())).toMatch(/^[0-9a-f-]{36}~listing$/)

  await page.reload()
  await ready(page)
  await expect(editor).toBeVisible()
  await page.goBack()
  await expect(editor).toHaveCount(0)
  await expect(backToList).toBeVisible()
  await page.goBack()
  await expect(backToList).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)
})

// The phone's Map is one sheet (the owner, Dec 29: "let's make the map one
// sheet"), as the map apps have it. A place takes the list's spot in it,
// under the tab bar, which stays in reach; one ✕ puts the place away,
// however it was opened, and the list is where it was. Until then a place
// opened in a second sheet over this one (Dec 13), with no way back that
// could be seen from a place opened in the list (the owner found it), and
// a stopgap for pushing it down (Dec 28). Positional, so a real browser.
test('phone: a place takes the list’s spot in the one sheet, and its ✕ puts the list back where it was', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const list = page.getByTestId('sheet-scroll')
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'settled').toBe(0)
  const top = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  // All the way up, where the list scrolls, and scrolled.
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await page.getByRole('button', { name: 'Drag to resize nearby list' }).click()
  await settled()
  const raised = await top()
  await list.evaluate((el) => el.scrollTo(0, 300))
  expect(await list.evaluate((el) => el.scrollTop), 'the list scrolls when it is up').toBe(300)

  const row = list.getByTestId('nearby-name').nth(4)
  const name = (await row.textContent())!.trim()
  await row.click()
  const place = page.getByTestId('map-listing')
  await expect(place.getByRole('heading').first()).toHaveText(name)
  // One sheet: the place is in the map's own, and nothing else is open.
  expect(await sheet.evaluate((el) => !!el.querySelector('[data-testid="map-listing"]')), 'the place is in the map’s sheet').toBe(true)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await settled()
  expect(await top(), 'the sheet did not move').toBe(raised)
  // The tab bar stays in reach under it.
  const bar = page.getByRole('navigation', { name: 'Primary' })
  expect(await bar.evaluate((nav) => {
    const r = nav.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !!hit && nav.contains(hit)
  }), 'the bar is not covered').toBe(true)
  await expect.poll(() => new URL(page.url()).searchParams.get('place')).not.toBeNull()

  // The ✕: on screen, in the sheet's corner, nothing over it.
  const close = sheet.getByRole('button', { name: 'Close', exact: true })
  await expect(close).toBeVisible()
  expect(await close.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return { onTop: hit === el || el.contains(hit), right: window.innerWidth - r.right }
  })).toMatchObject({ onTop: true })
  await close.click()
  await expect(place).toHaveCount(0)
  await settled()
  expect(await top(), 'the list is back at the height it had').toBe(raised)
  expect(await list.evaluate((el) => el.scrollTop), 'and scrolled where it was').toBe(300)
  expect(new URL(page.url()).searchParams.get('place')).toBeNull()
  await expect(sheet.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
})

test('phone: the ✕ is there for a place opened by its pin’s link too, and Back and Escape put a place away the same', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const list = page.getByTestId('sheet-scroll')
  const place = page.getByTestId('map-listing')
  await page.getByRole('button', { name: 'Expand nearby list' }).click()

  // Back.
  await list.getByTestId('nearby-name').first().click()
  await expect(place).toBeVisible()
  await page.goBack()
  await expect(place).toHaveCount(0)
  await expect(list.getByTestId('nearby-name').first()).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/${community}/map`)

  // Escape.
  await list.getByTestId('nearby-name').first().click()
  await expect(place).toBeVisible()
  const address = page.url()
  await page.keyboard.press('Escape')
  await expect(place).toHaveCount(0)

  // A place opened by its address (as a pin's link, or a reload, opens
  // it), with no list tapped first: the same ✕.
  await page.goto(address)
  await ready(page)
  await expect(place).toBeVisible()
  const close = sheet.getByRole('button', { name: 'Close', exact: true })
  await expect(close).toBeVisible()
  await close.click()
  await expect(place).toHaveCount(0)
  await expect(sheet).toBeVisible()
})

// Pulling the sheet down lowers it; it never closes, and a place stays in
// it (the ✕ is the place's way out). Until Dec 29 pushing a place's own
// sheet down closed the place, and a stopgap left the list lowered behind
// it without a bounce.
test('phone: pulling the sheet down lowers it with the place still in it; it never closes', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'settled').toBe(0)
  const shown = async () => Math.round((await sheet.evaluate((el) => (el.parentElement as HTMLElement).getBoundingClientRect().bottom)) - (await sheet.boundingBox())!.y)
  await settled()
  expect(await shown(), 'it starts lowered, as its handle').toBe(64)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().click()
  await expect(page.getByTestId('map-listing')).toBeVisible()
  await settled()
  const part = await shown()
  expect(part, 'a place shows part way up').toBeGreaterThan(300)

  // A finger on its handle, down past the foot of the screen.
  const handle = (await sheet.getByRole('button', { name: 'Drag to resize nearby list' }).boundingBox())!
  const x = Math.round(handle.x + handle.width / 2)
  const y = Math.round(handle.y + handle.height / 2)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= 14; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 40 }] })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await settled()
  await expect(sheet).toBeVisible()
  expect(await shown(), 'lowered to its handle, not closed').toBe(64)
  // The place is still in it, and its line names it.
  await expect(page.getByTestId('map-listing')).toHaveCount(1)
  await expect(page.getByTestId('sheet-peek-line')).toHaveText(/\S/)
  expect(new URL(page.url()).searchParams.get('place')).not.toBeNull()
})

// A row's sideways swipe (Save and Share) is the row's alone: the sheet
// under the finger doesn't move with it. And a swipe up on the list, part
// way, lifts the sheet before it scrolls. Both were hand-written in the
// old sheet; the library does them, and this is where it's seen.
test('phone: a sideways swipe on a row opens the row and leaves the sheet where it is', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'settled').toBe(0)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await settled()
  const top = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  const part = await top()
  const row = (await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().boundingBox())!
  const y = Math.round(row.y + row.height / 2)
  const cdp = await page.context().newCDPSession(page)
  const swipe = async (from: { x: number; y: number }, by: { x: number; y: number }) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] })
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(from.x + (by.x * i) / 10), y: Math.round(from.y + (by.y * i) / 10) }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  // Left 150px, with a little down in it.
  await swipe({ x: 300, y }, { x: -150, y: 12 })
  await expect(page.getByTestId('sheet-scroll').getByRole('button', { name: /^Save / }).first()).toBeVisible()
  await settled()
  expect(await top(), 'the sheet stayed where it was').toBe(part)

  // Up on the list, part way: the sheet lifts, and the list hasn't scrolled.
  await page.mouse.click(10, 10)
  await swipe({ x: page.viewportSize()!.width - 10, y: part + 150 }, { x: 0, y: -300 })
  await settled()
  expect(await top(), 'the sheet went up').toBeLessThan(part - 100)
  expect(await page.getByTestId('sheet-scroll').evaluate((el) => el.scrollTop), 'the list did not scroll on the way').toBe(0)
})

// What the move to the library was for (docs/one-sheet-plan.md): the old
// sheet set React state on every finger movement, half of every second
// while dragging on a slowed phone. Counted, never timed: how many times
// React committed while a finger dragged the Map's sheet, and that the
// sheet followed the finger.
test('phone: dragging the Map’s sheet follows the finger and renders nothing', { tag: '@mobile' }, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { reactCommits: number; __REACT_DEVTOOLS_GLOBAL_HOOK__: unknown }
    w.reactCommits = 0
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberRoot: () => void w.reactCommits++, onCommitFiberUnmount: () => {}, onPostCommitFiberRoot: () => {}, checkDCE: () => {} }
  })
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations({ subtree: true }).length), 'settled').toBe(0)
  await page.waitForTimeout(600)
  const commits = () => page.evaluate(() => (window as unknown as { reactCommits: number }).reactCommits)
  expect(await commits(), 'the count is running').toBeGreaterThan(0)

  const handle = (await sheet.getByRole('button', { name: 'Drag to resize nearby list' }).boundingBox())!
  const x = Math.round(handle.x + handle.width / 2)
  const y = Math.round(handle.y + handle.height / 2)
  const top = (await sheet.boundingBox())!.y
  const cdp = await page.context().newCDPSession(page)
  const before = await commits()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 12 }] })
    await page.waitForTimeout(16)
  }
  const moved = top - (await sheet.boundingBox())!.y
  const during = (await commits()) - before
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(moved, 'the sheet followed the finger up').toBeGreaterThanOrEqual(90)
  // One for the drag starting is allowed; ten movements are not ten renders.
  expect(during, 'React committed while the finger moved').toBeLessThanOrEqual(2)
})
