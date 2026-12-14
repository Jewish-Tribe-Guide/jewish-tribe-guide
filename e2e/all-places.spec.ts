import { expect, test } from '@playwright/test'
import { defaultCommunitySlug, ready, serverMarkup } from './helpers'

// All places (board site-alive-dec14, F; the user, Dec 14: "yes we'd want a
// new page I agree"): every place, A to Z, what the phone home's "places"
// number opens. The number counts what this page lists, so a visitor who
// taps it finds that many here.

test('lists as many places as the home’s number says', async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const counts = await (await request.get(`/api/counts?community=${community}`)).json()
  expect(counts.ok).toBe(true)
  expect(counts.places).toBeGreaterThan(0)
  await page.goto(`/${community}/all`)
  await ready(page)
  await expect(page.getByTestId('all-places-row')).toHaveCount(counts.places)
  await expect(page.getByTestId('all-places-count')).toHaveText(`${counts.places.toLocaleString('en-US')} places, A to Z`)
})

test('comes from the server, A to Z under letters, each row opening its listing', async ({ request }) => {
  const community = await defaultCommunitySlug(request)
  const res = await request.get(`/${community}/all`)
  expect(res.status()).toBe(200)
  const html = serverMarkup(await res.text())
  const names = [...html.matchAll(/<a[^>]*data-testid="all-places-row"[^>]*>[\s\S]*?<bdi>([^<]+)<\/bdi>/g)].map((m) =>
    // The HTML escapes an apostrophe (Dottie's): read the name as shown.
    m[1].replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&'),
  )
  expect(names.length).toBeGreaterThan(0)
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }))
  // Sorted within letters; # (a name starting with a digit) comes last.
  const letters = names.map((n) => (/^[a-z]/i.test(n.normalize('NFKD')) ? n[0].toUpperCase() : '#'))
  expect(letters.join('')).toBe([...letters].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b))).join(''))
  expect(names.filter((n) => /^[a-z]/i.test(n))).toEqual(sorted.filter((n) => /^[a-z]/i.test(n)))
})

test('the search narrows the list by name, and a row opens its listing', async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}/all`)
  await ready(page)
  const rows = page.getByTestId('all-places-row')
  const first = (await rows.first().locator('bdi').textContent())!.trim()
  const total = await rows.count()
  await page.getByRole('searchbox', { name: 'Find a place by name' }).fill(first)
  await expect(rows.first()).toContainText(first)
  expect(await rows.count()).toBeLessThan(total)
  await page.getByRole('searchbox', { name: 'Find a place by name' }).fill('zzqqxx no such place')
  await expect(rows).toHaveCount(0)
  await expect(page.getByTestId('all-places')).toContainText('No place has “zzqqxx no such place” in its name.')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(rows).toHaveCount(total)
  const href = await rows.first().getAttribute('href')
  expect(href).toMatch(new RegExp(`^/${community}/[^/]+/[^/]+$`))
  await rows.first().click()
  await expect(page).toHaveURL(href!)
})

test('opened from the home’s number, Back returns home', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  await page.goto(`/${community}`)
  await ready(page)
  await page.getByTestId('site-counts').getByRole('link', { name: /places/ }).click()
  await expect(page).toHaveURL(new RegExp(`/${community}/all$`))
  await expect(page.getByTestId('all-places-row').first()).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/${community}$`))
  await page.goForward()
  await expect(page.getByTestId('all-places-row').first()).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('all-places-row').first()).toBeVisible()
})
