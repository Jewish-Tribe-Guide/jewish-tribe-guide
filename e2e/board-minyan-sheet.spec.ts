import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultCommunity, minyanimCategory, ready, needs } from './helpers'

// Dec 16, board "Tapping a minyan on the board": a minyan tapped on the
// board opens its day at its shul over the board (a sheet on a phone; on a
// computer a small box beside the row, over the map: take two, Dec 16),
// not the shul's page. It replaces Oct 16's
// "opens its place on that minyan". The sheet is in the address, so Back
// closes it, Forward and a reload bring it back; its row stays shaded.
test('a minyan tapped on the board opens its day at its shul, a step in the address', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  // Tomorrow's first minyan, not today's: "the next minyan" changes while
  // the test runs when one is starting (within the hour it says "in 12
  // min", then "started", then leaves the board), and the row read, the
  // row tapped and the row after the reload were three different ones at
  // 4:30pm on Dec 24. Each day is a list of its own.
  const row = page.getByTestId('minyanim-rows').nth(1).getByTestId('minyan-open').first()
  await expect(row).toBeVisible()
  const time = (await row.getByTestId('minyan-time').innerText()).replace(/\s+/g, ' ').trim()
  const rowText = await row.innerText()
  await row.click()

  const name = page.getByTestId('day-sheet-shul').filter({ visible: true })
  await expect(name).toBeVisible()
  expect(rowText, 'the sheet is the tapped row’s shul').toContain((await name.innerText()).replace('›', '').trim())
  const tapped = page.locator('[data-testid="day-sheet-row"][data-tapped]').filter({ visible: true })
  await expect(tapped).toHaveCount(1)
  await expect(tapped).toContainText(time)
  // "Checked <date>" when the shul's times were ever checked; a shul never
  // checked says nothing (which comes first depends on the time of day).
  const checked = page.getByTestId('day-sheet-checked').filter({ visible: true })
  if (await checked.count()) await expect(checked).toContainText(/^Checked /)
  await expect(page.getByTestId('day-sheet-directions').filter({ visible: true })).toBeVisible()
  // Written once Next's navigation lands, a moment after the sheet shows.
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toMatch(/^minyan\//)
  const sheetParam = new URL(page.url()).searchParams.get('sheet')
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')

  // On a computer a box beside the row, pointing at it, with the map still
  // beside the board (no dimming, nothing in the map's place).
  const wide = (page.viewportSize()?.width ?? 0) >= 1024
  if (wide) await besideItsRow(page, row)

  await page.reload()
  await ready(page)
  await expect(name).toBeVisible()

  await page.goBack()
  await expect(name).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')
  // The last one tapped stays lightly shaded.
  await expect(page.locator('[data-testid="minyanim-rows"] li[data-on]')).toHaveCount(1)

  await page.goForward()
  await expect(name).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe(sheetParam)

  if (wide) {
    // A click anywhere else closes it, as Back does.
    await page.getByTestId('minyanim-box').getByRole('heading').first().click()
    await expect(name).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
    await row.click()
    await expect(name).toBeVisible()
    // Its own row again closes it, as a menu's button does.
    await row.click()
    await expect(name).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
    await row.click()
    await expect(name).toBeVisible()
  }

  // Its name opens the shul's own page.
  await name.click()
  await expect(page).toHaveURL(new RegExp(`/${community}/${shuls!.id}/[^?]+$`))
})

/** The box sits just beside the row, level with it, and nothing dims the
 *  page. */
async function besideItsRow(page: Page, row: Locator) {
  const box = page.getByTestId('row-popover')
  await expect(box).toBeVisible()
  await expect(box).toHaveAttribute('data-side', /right|left/)
  const b = (await box.boundingBox())!
  const r = (await row.boundingBox())!
  if ((await box.getAttribute('data-side')) === 'right') expect(b.x, 'just right of the row').toBeGreaterThanOrEqual(r.x + r.width)
  else expect(b.x + b.width, 'just left of the row').toBeLessThanOrEqual(r.x)
  expect(b.x - (r.x + r.width), 'not far from it').toBeLessThan(40)
  // Level with the row: its middle is within the box's height, where the
  // arrow points (the box moves up to fit when the row is low).
  const mid = r.y + r.height / 2
  expect(mid, 'row below the box’s top').toBeGreaterThan(b.y)
  // Or as near level as the window allows: the box stops 16px short of
  // the window's foot, so a row at the very foot of a page that can't
  // scroll further has its middle a few px under the box's bottom (2px
  // in CI on Dec 24, twice, at an hour whose shul's day sat there).
  expect(mid, 'row above the box’s bottom').toBeLessThan(b.y + b.height + 16)
  expect(await page.locator('[role="dialog"][aria-modal="true"]').count(), 'no dialog over the page').toBe(0)
}

// A day on a shul's page opens the same way: on a computer beside its row,
// with the whole day; a click elsewhere or Esc closes it.
test('a day on a shul’s page opens beside its row on a computer', { tag: '@desktop' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  // A shul with a day that opens: one with more to say than its times (a
  // note, a sign-up). Not "the first minyan's shul", which changes with
  // the hour: on Dec 24 at 3pm it was one whose days are plain lines, and
  // this failed every run.
  const day = page.locator('button[data-testid="davening-next-day"]').first()
  let found = false
  for (let i = 0; i < 12 && !found; i++) {
    await page.goto(`/${community}/${shuls!.id}?davening=1`)
    await ready(page)
    const rows = page.getByTestId('minyanim-rows').getByTestId('minyan-open')
    await expect(rows.first()).toBeVisible()
    if (i >= (await rows.count())) break
    await rows.nth(i).click()
    await page.getByTestId('day-sheet-shul').filter({ visible: true }).click()
    await expect(page).toHaveURL(new RegExp(`/${community}/${shuls!.id}/[^/?]+`))
    await expect(page.getByTestId('davening-next-day').first()).toBeVisible()
    found = (await day.count()) > 0
  }
  needs(found, 'No shul among the board’s first minyanim has a day that opens')
  await expect(day).toBeVisible()
  // In the middle of the window before it's clicked. Which shul this is
  // changes with the hour, and so where its day sits: on Dec 24 in CI it
  // was 14px from the window's foot, where the box stops 16px short, and
  // "level with its row" missed by 2px.
  await day.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await day.click()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toMatch(/^day\//)
  const box = page.getByTestId('row-popover')
  await expect(box.getByTestId('day-sheet-row').first()).toBeVisible()
  await besideItsRow(page, day)

  // Another day moves it there, without closing first.
  const next = page.locator('button[data-testid="davening-next-day"]').nth(1)
  if (await next.count()) {
    const was = new URL(page.url()).searchParams.get('sheet')
    await next.click()
    await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).not.toBe(was)
    await besideItsRow(page, next)
  }

  // Escape closes the box only, not the shul's page under it.
  const shulPage = new URL(page.url()).pathname
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
  expect(new URL(page.url()).pathname, 'still on the shul').toBe(shulPage)
  await expect(page.locator('button[data-testid="davening-next-day"]').first()).toBeVisible()

  await day.click()
  await expect(box).toBeVisible()
  await page.mouse.click(5, (await page.viewportSize())!.height - 5)
  await expect(box).toHaveCount(0)

  // Its own day again closes it.
  await day.click()
  await expect(box).toBeVisible()
  await day.click()
  await expect(box).toHaveCount(0)
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
})
