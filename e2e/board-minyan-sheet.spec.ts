import { expect, test } from '@playwright/test'
import { defaultCommunity, minyanimCategory, ready, needs } from './helpers'

// Dec 16, board "Tapping a minyan on the board": a minyan tapped on the
// board opens its day at its shul over the board (a sheet on a phone, the
// map's place on a computer), not the shul's page. It replaces Oct 16's
// "opens its place on that minyan". The sheet is in the address, so Back
// closes it, Forward and a reload bring it back; its row stays shaded.
test('a minyan tapped on the board opens its day at its shul, a step in the address', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  const row = page.getByTestId('minyanim-rows').getByTestId('minyan-open').first()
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
  await expect(page.getByTestId('day-sheet-checked').filter({ visible: true })).toContainText(/^Checked /)
  await expect(page.getByTestId('day-sheet-directions').filter({ visible: true })).toBeVisible()
  const sheetParam = new URL(page.url()).searchParams.get('sheet')
  expect(sheetParam).toMatch(/^minyan\//)
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')

  // On a computer it takes the map's place beside the board.
  const wide = (page.viewportSize()?.width ?? 0) >= 1024
  if (wide) await expect(page.getByTestId('minyan-panel')).toBeVisible()

  await page.reload()
  await ready(page)
  await expect(name).toBeVisible()

  await page.goBack()
  await expect(name).toHaveCount(0)
  expect(new URL(page.url()).searchParams.get('sheet')).toBeNull()
  expect(new URL(page.url()).searchParams.get('davening')).toBe('1')
  // The last one tapped stays lightly shaded.
  await expect(page.locator('[data-testid="minyanim-rows"] li[data-on]')).toHaveCount(1)

  await page.goForward()
  await expect(name).toBeVisible()
  expect(new URL(page.url()).searchParams.get('sheet')).toBe(sheetParam)

  // Its name opens the shul's own page.
  await name.click()
  await expect(page).toHaveURL(new RegExp(`/${community}/${shuls!.id}/[^?]+$`))
})
