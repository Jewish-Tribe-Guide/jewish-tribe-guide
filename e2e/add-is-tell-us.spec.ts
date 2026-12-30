import { expect, test } from '@playwright/test'
import { categoryWithHoursField, defaultCommunity, homeSearchBox, ready } from './helpers'

// Every Add opens the Tell us box (Dec 29). "How do I add a listing" in
// search did; "how do I add a restaurant" was a link to the Food page and
// an older add form there ("Add a Food"), as were the admin's Reports
// links and old bookmarks, all by `?form=create`. The same question went
// two ways by its wording. Watched in a real browser before it was
// changed: the first opened "Tell us", the second "Add a Food".

test('search: “how do I add a <kind>” opens the Tell us box where you are, on that kind', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithHoursField(request, community)
  await page.goto(`/${community}`)
  await ready(page)
  const box = await homeSearchBox(page)
  await box.fill(`how do I add a ${category.label.toLowerCase()}`)
  const line = page.getByText(new RegExp(`^Add a ${category.label} listing$`, 'i')).filter({ visible: true }).first()
  await expect(line).toBeVisible()
  await line.click()

  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe('tell-us')
  expect(new URL(page.url()).pathname, 'it stays where it was').toBe(`/${community}`)
  expect(new URL(page.url()).searchParams.get('form')).toBeNull()
  // The box: one place to write, as every Add opens (Dec 24).
  await expect(page.getByRole('dialog', { name: 'Tell us' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: /^Add a / })).toHaveCount(0)
})

test('a link with ?form=create opens the page’s Tell us box, and the ask leaves the address', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithHoursField(request, community)
  await page.goto(`/${community}/${category.id}?form=create`)
  await ready(page)

  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBe('tell-us-here')
  await expect.poll(() => new URL(page.url()).searchParams.get('form')).toBeNull()
  await expect(page.getByRole('dialog', { name: 'Tell us' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: /^Add a / })).toHaveCount(0)

  // Back closes the box and stays on the page; it doesn't open again.
  await page.goBack()
  await expect.poll(() => new URL(page.url()).searchParams.get('sheet')).toBeNull()
  expect(new URL(page.url()).pathname).toBe(`/${community}/${category.id}`)
  await expect(page.getByRole('dialog').filter({ visible: true })).toHaveCount(0)
})
