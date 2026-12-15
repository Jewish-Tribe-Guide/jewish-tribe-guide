import { expect, test, type Locator, type Page } from '@playwright/test'
import { categories, defaultCommunitySlug, ready } from './helpers'

// A grey search box stays grey while you type in it (the user, Dec 15:
// "Yes, keep them grey"). It used to turn white with a ring on focus; the
// map's box never did, nor does an iPhone's own search field. The caret
// and the keyboard say you're typing.

async function look(box: Locator) {
  return box.evaluate((el) => {
    const s = getComputedStyle(el)
    return { background: s.backgroundColor, shadow: s.boxShadow }
  })
}

async function staysTheSame(page: Page, box: Locator, input: Locator) {
  await expect(box).toBeVisible()
  const before = await look(box)
  await input.focus()
  await expect(input).toBeFocused()
  expect(await look(box)).toEqual(before)
  await page.keyboard.type('a')
  expect(await look(box)).toEqual(before)
}

test('All places: the search box stays grey while typing', async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}/all`)
  await ready(page)
  const input = page.getByRole('searchbox', { name: 'Find a place by name' }).or(page.getByLabel('Find a place by name'))
  await staysTheSame(page, page.locator('label').filter({ has: input }), input)
})

test('a category page: the search box stays grey while typing', async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const [category] = await categories(request, community)
  await page.goto(`/${community}/${category!.id}`)
  await ready(page)
  const box = page.getByTestId('category-ask-box').filter({ visible: true }).first()
  await staysTheSame(page, box, box.getByRole('textbox').or(box.getByRole('searchbox')).first())
})
