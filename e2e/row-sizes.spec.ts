import { expect, test } from '@playwright/test'
import { categories, defaultCommunitySlug, needs, ready } from './helpers'

// A phone row's words at WhatsApp's sizes (board whatsapp-plain-2, part 2;
// the user, Dec 14: "If bigger name rows follows whatsapp then we can do
// it"): the name 17px, the line under it 15px, how far 14px as WhatsApp's
// time is. A computer keeps its own (name 18px, facts 14px).

async function rowPage(page: import('@playwright/test').Page) {
  const community = await defaultCommunitySlug(page.request)
  const cats = (await categories(page.request, community)).filter((c) => c.kind === 'listing' && c.hasAddress !== false)
  let id: string | undefined
  for (const c of cats) {
    const body = await (await page.request.get(`/api/resources?category=${c.id}&community=${community}`, { timeout: 45_000 })).json()
    if (body.ok && body.resources.length > 0) { id = c.id; break }
  }
  needs(!!id, 'needs a category with listings')
  await page.addInitScript(() => localStorage.setItem('jpc:row-look', 'list'))
  await page.goto(`/${community}/${id}`)
  await ready(page)
  await expect(page.getByTestId('row-name').first()).toBeVisible()
}

const size = (l: import('@playwright/test').Locator) => l.evaluate((e) => getComputedStyle(e).fontSize)

test('a phone row: name 17px, the line under it 15px', { tag: '@mobile' }, async ({ page }) => {
  await rowPage(page)
  expect(await size(page.getByTestId('row-name').first()), 'the name').toBe('17px')
  expect(await size(page.getByTestId('row-facts').first()), 'the line under it').toBe('15px')
})

test('a computer row keeps its sizes', { tag: '@desktop' }, async ({ page }) => {
  await rowPage(page)
  expect(await size(page.getByTestId('row-name').first()), 'the name').toBe('18px')
  expect(await size(page.getByTestId('row-facts').first()), 'the line under it').toBe('14px')
})
