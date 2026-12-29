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
  await expect.poll(() => editingIn(page.url())).toBe(`${place}~listing`)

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
  await expect.poll(() => editingIn(page.url())).toBe(`${place}~listing`)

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

// A listing opened on the phone's map is the category page's sheet, over
// the tab bar, not half of the map's own sheet under it, where it seemed
// to be all there was (the user, Dec 13: "Yes, full sheet"). Closed, the
// map and its bar are back. Positional, so a real browser.
test('phone: a listing opened on the map covers the tab bar, and closing it brings the bar back', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().click()
  const listing = page.getByTestId('map-listing')
  await expect(listing).toBeVisible()

  const bar = page.getByRole('navigation', { name: 'Primary' })
  const onTop = () =>
    bar.evaluate((nav) => {
      const r = nav.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return !!hit && nav.contains(hit)
    })
  await expect.poll(onTop, 'the listing’s sheet is over the bar').toBe(false)
  expect(await page.getByTestId('map-sheet').evaluate((sheet) => !!sheet.querySelector('[data-testid="map-listing"]')), 'not inside the map’s own sheet').toBe(false)

  await page.keyboard.press('Escape')
  await expect(listing).toHaveCount(0)
  await expect.poll(onTop, 'the bar is back').toBe(true)
  expect(new URL(page.url()).searchParams.get('place')).toBeNull()
})

// One sheet at a time (the user, Dec 14): with the list pulled all the
// way up, a listing opened from it showed as a second sheet over the
// first, the list dimmed behind it. Now the list's sheet goes down out of
// sight while the listing is open and comes back where it was.
test('phone: the raised list goes out of sight under a listing, and comes back as it was', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const handle = page.getByRole('button', { name: 'Expand nearby list' })
  await handle.click()
  await page.getByRole('button', { name: 'Drag to resize nearby list' }).click()
  const sheet = page.getByTestId('map-sheet')
  const top = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length), 'settled').toBe(0)
  const raised = await top()
  const height = page.viewportSize()!.height
  expect(raised, 'pulled up past half').toBeLessThan(height / 2)

  await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().click()
  await expect(page.getByTestId('map-listing')).toBeVisible()
  // Below the bottom of the map's box (which ends at the tab bar), so
  // none of it shows.
  const boxBottom = await sheet.evaluate((el) => Math.round(((el as HTMLElement).offsetParent as HTMLElement).getBoundingClientRect().bottom))
  await expect.poll(top, 'the list is below the map').toBeGreaterThanOrEqual(boxBottom)

  await page.keyboard.press('Escape')
  await expect(page.getByTestId('map-listing')).toHaveCount(0)
  await expect.poll(top, 'the list is back where it was').toBe(raised)
})

// The user, Dec 28: a place open from a half-height list, pushed down,
// "comes back up with the list". Pushing a sheet down asks for the map, so
// the list comes back lowered, as its handle alone; Back still brings it
// back as it was. A drag and where things end up, so a real browser.
test('phone: a place pushed down leaves the list lowered; Back brings it back as it was', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}/map`)
  await ready(page)
  const sheet = page.getByTestId('map-sheet')
  const settled = () => expect.poll(() => sheet.evaluate((el) => el.getAnimations().length), 'settled').toBe(0)
  const tall = () => sheet.evaluate((el) => Math.round(el.getBoundingClientRect().height))
  await settled()
  const lowered = await tall()
  await page.getByRole('button', { name: 'Expand nearby list' }).click()
  await settled()
  const half = await tall()
  expect(half, 'the list is up at half').toBeGreaterThan(lowered + 100)

  const openPlace = async () => {
    await page.getByTestId('sheet-scroll').getByTestId('nearby-name').first().click()
    await expect(page.getByTestId('map-listing')).toBeVisible()
    await expect.poll(() => page.getByRole('dialog').evaluate((el) => el.getAnimations({ subtree: true }).length), 'the place has come up').toBe(0)
  }

  // Pushed down by its handle, well past halfway.
  await openPlace()
  // Where the list's top edge is on every frame from here: coming back,
  // it rose 41px past where it ends and fell again, the slide up racing
  // the shrink to its handle (the user, Dec 28: "it goes up and down very
  // quickly").
  await page.evaluate(() => {
    const w = window as unknown as { listTops: number[]; watching: boolean }
    w.listTops = []
    w.watching = true
    const el = document.querySelector('[data-testid="map-sheet"]')!
    const tick = () => {
      w.listTops.push(Math.round(el.getBoundingClientRect().top))
      if (w.watching) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const handle = (await page.getByRole('button', { name: 'Drag to resize', exact: true }).boundingBox())!
  const x = handle.x + handle.width / 2
  await page.mouse.move(x, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, handle.y + 200, { steps: 8 })
  await page.mouse.move(x, page.viewportSize()!.height - 20, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId('map-listing')).toHaveCount(0)
  await settled()
  expect(await tall(), 'pushed down: the list is its handle alone').toBe(lowered)
  const tops = await page.evaluate(() => {
    const w = window as unknown as { listTops: number[]; watching: boolean }
    w.watching = false
    return w.listTops
  })
  expect(tops.length, 'the list was watched as it came back').toBeGreaterThan(10)
  expect(tops.at(-1)! - Math.min(...tops), 'the list comes straight up to its place, never past it and back').toBeLessThanOrEqual(2)
  await expect(page.getByRole('button', { name: /Expand nearby list$/ })).toBeVisible()

  // Back, from a list at half: as it was.
  await page.getByRole('button', { name: /Expand nearby list$/ }).click()
  await settled()
  await openPlace()
  await page.goBack()
  await expect(page.getByTestId('map-listing')).toHaveCount(0)
  await settled()
  expect(await tall(), 'Back: the list as it was, at half').toBe(half)
})
