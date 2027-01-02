import { expect, test } from '@playwright/test'
import { openAdmin } from '../e2e/helpers'
import { TEST_COMMUNITY } from '../scripts/testCommunity.mjs'

// Refuah on the Lists screen (Jan 2): a list the site reads that no admin
// added. On the seed, whose hospitals are matched to it. Read-only.
test('Lists has Refuah, with its hospitals and no Remove, and Back returns', async ({ page }) => {
  await openAdmin(page, `/${TEST_COMMUNITY}/admin/lists`)
  await page.getByRole('region', { name: 'Lists added' }).getByRole('button', { name: /^Refuah/ }).click()
  const head = page.getByTestId('one-list')
  await expect(head).toContainText('Comes with the site')
  await expect(head.getByRole('button', { name: 'Remove' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Open / }).first()).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  // The address is written once the move lands; a reload before it is one of Lists.
  await expect(page).toHaveURL(/lists=Refuah/)
  await page.reload()
  await expect(head).toContainText('Comes with the site')
  await page.goBack()
  await expect(page.getByTestId('lists-screen')).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}.lists.png` })
})
