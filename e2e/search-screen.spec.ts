import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { categories, categoryWithDistances, defaultCommunity, needs, ready, type Category } from './helpers'
import { DAYS, onDay } from './fixedDays'

// A phone's home search takes the whole screen (boards S4–S7, Dec 14), as
// WhatsApp's does: its own address (?sheet=search), so Back closes it. In a
// real browser: Next's router and popstate's order are real only here
// (AGENTS.md).

const sheetParam = (page: Page) => new URL(page.url()).searchParams.get('sheet')

async function openScreen(page: Page) {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}`)
  await ready(page)
  await page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' }).click()
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  // Its box glides up and the rest fades in (search-glide.spec.ts): what
  // these tests measure is the screen once it's there.
  await screen.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
  return { community, screen }
}

test('tapping the home box opens the search screen, and Back closes it on the home', { tag: '@mobile' }, async ({ page }) => {
  const { community, screen } = await openScreen(page)
  await expect.poll(() => sheetParam(page)).toBe('search')
  // It covers the page: the header and the tab bar are under it.
  const box = (await screen.boundingBox())!
  expect(box.y).toBe(0)
  expect(box.height).toBe(page.viewportSize()!.height)
  // Before typing: Right now, and nothing between it and the box when
  // nothing is saved (board S8b): the categories aren't on this screen.
  await expect(screen.getByTestId('search-screen-tiles')).toHaveCount(0)
  await expect(screen.getByTestId('search-screen-saved')).toHaveCount(0)
  await expect(screen.getByRole('heading', { name: 'Right now' })).toBeVisible()
  await expect(screen.getByRole('textbox', { name: 'Search resources' })).toBeFocused()

  await page.goBack()
  await expect(screen).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe(`/${community}`)
  expect(sheetParam(page)).toBeNull()
  // Back too: the box isn't left looking as if still searching.
  await expect(page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' })).not.toBeFocused()
  await page.goForward()
  await expect(page.getByTestId('search-screen')).toBeVisible()

  // Its own chevron is Back.
  await page.getByTestId('search-screen-back').click()
  await expect(page.getByTestId('search-screen')).toHaveCount(0)
  expect(sheetParam(page)).toBeNull()
  // The home box lets go of the focus it gets back, as the Map's does: not
  // white and ringed with the keyboard up, as if still searching (the user,
  // Dec 15). That doesn't open it again; a tap on it does.
  const home = page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' })
  await expect(home).not.toBeFocused()
  await page.waitForTimeout(500)
  await expect(page.getByTestId('search-screen')).toHaveCount(0)
  await home.click()
  await expect(page.getByTestId('search-screen')).toBeVisible()
})

test('a reload on ?sheet=search opens the screen over everything', { tag: '@mobile' }, async ({ page }) => {
  const community = await defaultCommunity(page)
  await page.goto(`/${community}?sheet=search`)
  await ready(page)
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  const band = (await screen.getByTestId('search-screen-band').boundingBox())!
  expect(band.y).toBe(0)
})

test('typed, the rows are the page’s, nearest first', { tag: '@mobile' }, async ({ page, request }) => {
  const { category } = await categoryWithDistances(request, await defaultCommunity(page))
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(category.pluralLabel)
  const rows = screen.getByTestId('search-screen-row')
  await expect(rows.first()).toBeVisible()
  await expect(screen.getByRole('heading', { name: 'Right now' })).toHaveCount(0)
  // No answer card above them (S5).
  await expect(screen.getByTestId('search-lines')).toHaveCount(0)
  const miles = (await rows.allInnerTexts()).map((t) => /([\d.]+) mi\b/.exec(t)?.[1]).filter(Boolean).map(Number)
  expect(miles.length, 'the rows say how far').toBeGreaterThan(1)
  expect(miles, 'nearest first').toEqual([...miles].sort((a, b) => a - b))
})

test('nothing found: says so, with Ask in a WhatsApp group and Add', { tag: '@mobile' }, async ({ page }) => {
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill('zqxw qvvjk')
  const nothing = screen.getByTestId('search-nothing')
  await expect(nothing).toContainText('Nothing in the guide for “zqxw qvvjk”.')
  await expect(nothing.getByRole('button', { name: 'Ask in a WhatsApp group' })).toBeVisible()
  await expect(nothing.getByRole('button', { name: /Add zqxw qvvjk/ })).toBeVisible()
})

test.describe('late at night', () => {
  // fixedDays' Tuesday, at 11:50 PM: every mincha of the day is over.
  test.use({ serviceWorkers: 'block' })
  test('a minyan search with none left says so, as Minyanim by time does', { tag: '@mobile' }, async ({ page }) => {
    await page.route('**/api/zmanim?**', (route) => route.fulfill({ json: { ok: true, data: DAYS.tuesday.zmanim } }))
    await page.clock.setFixedTime(new Date('2026-10-13T23:50:00-04:00'))
    const { screen } = await openScreen(page)
    await screen.getByRole('textbox', { name: 'Search resources' }).fill('mincha tonight')
    await expect(screen.getByTestId('search-screen-minyanim-none')).toHaveText('No more Mincha today.')
  })

  // No day typed: on into tomorrow, as Minyanim by time does, with no "No
  // more Mincha today." first (board M4, the user, Dec 14: "fix both").
  test('a minyan search with no day typed runs on into tomorrow', { tag: '@mobile' }, async ({ page }) => {
    await page.route('**/api/zmanim?**', (route) => route.fulfill({ json: { ok: true, data: DAYS.tuesday.zmanim } }))
    await page.clock.setFixedTime(new Date('2026-10-13T23:50:00-04:00'))
    const { screen } = await openScreen(page)
    await screen.getByRole('textbox', { name: 'Search resources' }).fill('mincha')
    await expect(screen.getByTestId('search-screen-minyanim-tomorrow')).toHaveText(/^Tomorrow · Oct 14/)
    await expect(screen.getByTestId('search-screen-minyanim-tomorrow-rows').getByRole('listitem').first()).toContainText('Mincha')
    await expect(screen.getByTestId('search-screen-minyanim-none')).toHaveCount(0)
  })
})

test('closing the screen empties its box', { tag: '@mobile' }, async ({ page }) => {
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill('zqxw')
  await page.goBack()
  await expect(screen).toHaveCount(0)
  await expect(page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' })).toHaveValue('')
})

test('a row opens its listing', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithDistances(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`, { timeout: 45_000 })).json()
  const place = (body.resources as { name: string }[])[0]!
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(place.name)
  await screen.getByTestId('search-screen-row').filter({ hasText: place.name }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith(`/${community}/${category.id}/`))
  // The home is kept alive, hidden, behind the page it went to.
  await expect(page.getByTestId('search-screen')).toBeHidden()
  await expect(page.getByText(place.name).filter({ visible: true }).first()).toBeVisible()
})

// The Oct 13 bug, from the phone's screen: a second search to a page
// already visited showed the whole list, the box empty.
test('Enter goes to the rows’ page, and a second search there lands on it', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithDistances(request, community)
  const { screen } = await openScreen(page)
  const box = screen.getByRole('textbox', { name: 'Search resources' })
  await box.fill(category.pluralLabel)
  await expect(screen.getByTestId('search-screen-row').first()).toBeVisible()
  await box.press('Enter')
  await page.waitForURL((url) => url.pathname === `/${community}/${category.id}`)
  await expect(page.getByTestId('search-screen')).toBeHidden()

  await page.goBack()
  await page.waitForURL((url) => url.pathname === `/${community}`)
  const again = page.getByTestId('search-screen').or(page.getByTestId('phone-hero')).first()
  if (!(await page.getByTestId('search-screen').isVisible())) await page.getByTestId('phone-hero').getByRole('textbox', { name: 'Search resources' }).click()
  const box2 = page.getByTestId('search-screen').getByRole('textbox', { name: 'Search resources' })
  await expect(again).toBeVisible()
  await box2.fill(`${category.pluralLabel} near me`)
  await expect(page.getByTestId('search-screen-row').first()).toBeVisible()
  await box2.press('Enter')
  await page.waitForURL((url) => url.pathname === `/${community}/${category.id}` && url.searchParams.has('q'))
  await expect(page.getByRole('searchbox').filter({ visible: true }).first()).not.toHaveValue('')
})

type Listing = { id: string; name: string; category: string; photo?: unknown; address?: string | null }

/** A saved place with a picture, one without, and a category to save a
 *  search in, from the community's real listings. */
async function toSave(request: APIRequestContext, community: string) {
  let pictured: Listing | undefined
  let plain: Listing | undefined
  let category: Category | undefined
  for (const c of (await categories(request, community)).filter((c) => c.kind === 'listing')) {
    const body = await (await request.get(`/api/resources?category=${c.id}&community=${community}`)).json()
    for (const r of (body.resources ?? []) as Listing[]) {
      const has = typeof r.photo === 'string' && r.photo.trim() !== ''
      if (has && !pictured) pictured = r
      if (!has && !plain) plain = r
    }
    category ??= c
    if (pictured && plain) break
  }
  needs(pictured, 'a listing with a picture')
  needs(plain, 'a listing without one')
  needs(category, 'a listing category')
  return { pictured, plain, category }
}

test('something saved: Saved sits under the box, newest first, each place its own picture (S8d)', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { pictured, plain, category } = await toSave(request, community)
  const href = `/${community}/${category.id}?q=challah`
  await page.addInitScript(
    ([pins, searches]) => {
      localStorage.setItem('jpc:pinned-listings', pins)
      localStorage.setItem('jpc:saved-searches', searches)
    },
    [
      JSON.stringify([plain, pictured].map((l) => ({ id: l.id, categoryId: l.category }))),
      JSON.stringify([{ key: href, words: 'challah', kind: 'category', categoryId: category.id, href, filtered: false }]),
    ] as const,
  )
  const { screen } = await openScreen(page)
  const saved = screen.getByTestId('search-screen-saved')
  await expect(saved).toBeVisible()
  const items = saved.getByTestId('search-screen-saved-item')
  await expect(items).toHaveCount(3)
  // Places newest first, then the search.
  await expect(items.nth(0)).toContainText(pictured.name)
  await expect(items.nth(1)).toContainText(plain.name)
  await expect(items.nth(2)).toContainText('“challah”')
  await expect(items.nth(2)).toContainText(category.pluralLabel)
  // A place's own picture; one without gets its category's line glyph in
  // grey, not the category's colour.
  await expect(items.nth(0).locator('img')).toHaveCount(1)
  await expect(items.nth(1).locator('img')).toHaveCount(0)
  await expect(items.nth(1).locator('svg')).toHaveCount(1)
  // It sits in the band with the box, above Right now.
  const band = (await screen.getByTestId('search-screen-band').boundingBox())!
  const row = (await saved.boundingBox())!
  expect(row.y).toBeGreaterThan(band.y)
  expect(row.y + row.height).toBeLessThanOrEqual(band.y + band.height)
  // Smaller than Right now's rows, as Google's are (the user, Dec 14: "Are
  // the saved places too big?"): a 36px picture, the name at 15px.
  for (const i of [0, 1, 2]) {
    const icon = (await items.nth(i).locator(':scope > *').first().boundingBox())!
    expect(Math.round(icon.height)).toBe(36)
  }
  await expect(items.nth(0).locator('span span').first()).toHaveCSS('font-size', '15px')

  // A tap opens the place.
  await items.nth(0).click()
  await expect(page.getByTestId('search-screen')).toBeHidden()
  await expect.poll(() => new URL(page.url()).pathname).toContain(`/${community}/${pictured.category}/`)
})

test('a saved search opens its page', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await toSave(request, community)
  const href = `/${community}/${category.id}?q=challah`
  await page.addInitScript((searches) => localStorage.setItem('jpc:saved-searches', searches), JSON.stringify([{ key: href, words: 'challah', kind: 'category', categoryId: category.id, href, filtered: false }]))
  const { screen } = await openScreen(page)
  await screen.getByTestId('search-screen-saved-item').click()
  await expect.poll(() => { const u = new URL(page.url()); return `${u.pathname}?q=${u.searchParams.get('q')}` }).toBe(href)
})

// Board S8: in each row's name, the letters typed are grey.
test('typed, the letters typed are grey in each row’s name (S8)', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunity(page)
  const { category } = await categoryWithDistances(request, community)
  const body = await (await request.get(`/api/resources?category=${category.id}&community=${community}`, { timeout: 45_000 })).json()
  const place = (body.resources as { name: string }[]).find((r) => /^[A-Za-z]{4,}/.test(r.name))
  needs(place, `a ${category.id} listing whose name starts with a word`)
  const word = place!.name.match(/^[A-Za-z]+/)![0]
  const { screen } = await openScreen(page)
  await screen.getByRole('textbox', { name: 'Search resources' }).fill(place!.name.toLowerCase())
  const row = screen.getByTestId('search-screen-row').filter({ hasText: place!.name }).first()
  await expect(row.getByTestId('row-name-typed').first()).toHaveText(word)
  await expect(row.getByTestId('row-name')).toHaveText(place!.name)
  const [grey, ink] = await row.getByTestId('row-name').evaluate((el) => [getComputedStyle(el.querySelector('mark')!).color, getComputedStyle(el).color])
  expect(grey).not.toBe(ink)
})

test.describe('dark', () => {
  test.use({ colorScheme: 'dark' })
  // Google's dark search (the user's screenshot, Dec 14): the box's section
  // and the list one near-black, a thin black strip between, and the box a
  // clearly lighter grey. Before, the list was full black and the box barely
  // stood out from its section.
  test('the screen is Google’s near-black, the box lighter, a black strip between', { tag: '@mobile' }, async ({ page }) => {
    // A Tuesday lunchtime, so Right now has open places to list.
    await onDay(page, 'tuesday')
    const { screen } = await openScreen(page)
    await expect(screen.getByTestId('search-screen-right-now')).toBeVisible()
    const bg = (sel: string) => screen.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(await bg('[data-testid="search-screen-band"]')).toBe('rgb(19, 19, 19)')
    await expect(screen.getByTestId('search-screen-band')).toHaveCSS('border-bottom-color', 'rgb(0, 0, 0)')
    const box = await screen.getByRole('textbox').evaluate((el) => getComputedStyle(el.closest('.rounded-full')!).backgroundColor)
    expect(box).toBe('rgb(48, 48, 48)')
    // A Right now row, as the list paints it.
    const row = await screen.getByTestId('search-screen-right-now').getByTestId('search-screen-row').first().evaluate((el) => {
      let at: Element | null = el.querySelector('*') ?? el
      while (at && getComputedStyle(at).backgroundColor === 'rgba(0, 0, 0, 0)') at = at.parentElement
      return at ? getComputedStyle(at).backgroundColor : null
    })
    expect(row).toBe('rgb(19, 19, 19)')
  })
})
