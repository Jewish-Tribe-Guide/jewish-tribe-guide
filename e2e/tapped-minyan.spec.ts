import { expect, test } from '@playwright/test'
import { defaultCommunity, minyanimCategory, ready, needs } from './helpers'

// Oct 16: a minyan tapped in Minyanim by time opens its place on that
// minyan, the time it showed at the top, rather than at the top of the
// place for the visitor to find it in the table. The whole way through a
// real app: the row's link, the listing's own address, the box.
test('a minyan tapped in Minyanim by time opens its place on that minyan', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const shuls = await minyanimCategory(request, community)
  needs(shuls, 'No category with minyanim')

  await page.goto(`/${community}/${shuls!.id}?davening=1`)
  await ready(page)
  // Late in the day there may be nothing left today: the list runs on
  // into tomorrow (board M4, Dec 14).
  const row = page.locator('[data-testid="minyanim-rows"] a, [data-testid="minyanim-tomorrow-rows"] a').first()
  await expect(row).toBeVisible()
  const time = (await row.getByTestId('minyan-time').innerText()).trim()
  await row.click()

  const box = page.getByTestId('tapped-minyan').filter({ visible: true })
  await expect(box).toBeVisible()
  await expect(box).toContainText(time)
})
