import { expect, test, type Page } from '@playwright/test'
import { categories, defaultCommunity, statusPage, listingCounts, ready, needs } from './helpers'
import { DAYS, onDay } from './fixedDays'

// The phone home (the user, Oct 17), on a real build, at a fixed moment for
// each kind of day: who keeps the guide right at the top (and the sheet it
// opens), Right now, and the categories as tiles.
//
// The week's zmanim are stood in for with page.route, since /api/zmanim
// answers for the real today: Friday Oct 16, 2026 in Philadelphia, candles
// 6:01 PM, havdalah Saturday 6:59 PM, as Hebcal gives them. What's in the
// guide is the test project's own, so only what doesn't depend on it is
// asserted.

// The service worker is kept out: once it controls the page, it fetches
// /api/zmanim itself, where page.route can't stand in for it.
test.use({ timezoneId: 'America/New_York', serviceWorkers: 'block' })

// The eruvim as /api/eruv gives them, stood in for: the real route reads
// each eruv's site as it answers, so what it says depends on the day and
// the network. Two read from their sites, one with only a hotline.
const ERUVIM = [
  { id: 'center-city', name: 'Center City Eruv', hotline: null, statusUrl: 'https://example.org/', statusDated: false, status: 'up', statusWords: 'Up', statusPostedOn: null, statusCheckedAt: '2026-10-16T17:25:00Z', statusErrorAt: null, statusError: null },
  { id: 'university-city', name: 'University City Eruv', hotline: null, statusUrl: 'https://example.org/', statusDated: false, status: 'up', statusWords: 'Up', statusPostedOn: null, statusCheckedAt: '2026-10-16T17:25:00Z', statusErrorAt: null, statusError: null },
  { id: 'northeast', name: 'Northeast Eruv', hotline: '(215) 333-ERUV', statusUrl: null, statusDated: false, status: null, statusWords: null, statusPostedOn: null, statusCheckedAt: null, statusErrorAt: null, statusError: null },
]

async function openHome(page: Page, day: keyof typeof DAYS) {
  const community = await defaultCommunity(page)
  await page.route(
    (url) => url.pathname === '/api/eruv',
    (route) => route.fulfill({ json: { ok: true, available: true, timezone: 'America/New_York', candles: null, eruvim: ERUVIM, mapsVersion: null } }),
  )
  await onDay(page, day)
  await page.goto(`/${community}`)
  await ready(page)
  // A phone's first render is the computer's layout, with the computer's
  // copy of Right now, until the screen is measured (useIsMobile, Oct 16),
  // which is a render after React has the page.
  const phone = await page.evaluate(() => matchMedia('(max-width: 639px), (max-height: 639px)').matches)
  if (phone) await expect(page.locator('[data-testid="right-now"][data-wide]')).toHaveCount(0)
  return community
}

test.describe('on a phone', { tag: '@mobile' }, () => {

  // Board home-current-dec13 (Dec 13): the guide's name, large, who
  // started it, and how it stays current; it replaced a greeting.
  test('the guide’s name, large, who started it, the search right under it', async ({ page }) => {
    await openHome(page, 'tuesday')
    const top = page.getByTestId('home-title')
    // the same name the header carries
    const name = (await top.locator('[data-home-title]').textContent())?.trim() ?? ''
    expect(name).not.toBe('')
    await expect(page.locator('header')).toContainText(name)
    await expect(top).toContainText('Started by two friends')
    await expect(page.getByText(/Good (morning|afternoon|evening)/)).toHaveCount(0)
    // No headline and no mission on show; the search right under it.
    // (The headline is still the page's heading, for screen readers: a 1px box.)
    const title = await page.getByTestId('phone-hero').getByRole('heading', { level: 1 }).boundingBox()
    expect(title?.height ?? 0).toBeLessThanOrEqual(1)
    const search = page.getByRole('textbox', { name: 'Search resources' }).filter({ visible: true })
    await expect(search).toBeVisible()
    const g = await top.boundingBox()
    const sb = await search.boundingBox()
    expect((sb?.y ?? 0) - ((g?.y ?? 0) + (g?.height ?? 0))).toBeLessThan(30)
  })

  // The header's own name hides while the large one shows, and comes back
  // once it has gone under the header (the user, Dec 13: iOS's large title).
  // Not the community switcher, which the seed has (it shows UES too): it is
  // how you get to another community. Live Philly has one, so its header
  // has the plain name; this puts one in the header to see it tuck, as the
  // site's rule and its observer would.
  test('the header’s name waits until the large name has scrolled under it; the switcher stays', async ({ page }) => {
    await openHome(page, 'tuesday')
    await expect(page.locator('header').getByRole('button', { name: /switch community/ })).toHaveCSS('opacity', '1')
    await page.locator('header').evaluate((h) => {
      const s = document.createElement('span')
      s.className = 'site-name-tucks'
      s.id = 'probe-name'
      s.textContent = 'name'
      h.appendChild(s)
    })
    const inBar = page.locator('#probe-name')
    await expect(inBar).toHaveCSS('opacity', '0')
    await page.mouse.wheel(0, 200)
    await expect(inBar).toHaveCSS('opacity', '1')
    await page.evaluate(() => scrollTo(0, 0))
    await expect(inBar).toHaveCSS('opacity', '0')
  })

  // It breaks only between its two parts, and drops the dot when it does
  // (the user, Dec 13): one line at 390, the second part whole on its own
  // line when the text is larger.
  test('the line under the name breaks only between its two parts', async ({ page }) => {
    await openHome(page, 'tuesday')
    const row = page.getByTestId('home-title').locator('.flex-wrap')
    const parts = row.locator(':scope > span')
    const lines = async () => (await parts.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
    await expect.poll(async () => (await row.boundingBox())?.height).toBeLessThanOrEqual(24)
    await page.evaluate(() => { document.documentElement.style.fontSize = '26px' })
    await expect.poll(async () => (await row.boundingBox())?.height ?? 0).toBeGreaterThan(40)
    // each part is still one line on its own
    for (const h of await lines()) expect(h).toBeLessThan(40)
    // the second part's dot starts the line, so it is clipped out of view
    const link = await page.getByTestId('how-we-keep-it-current').boundingBox()
    const box = await row.locator('..').boundingBox()
    expect((link?.x ?? 0) - (box?.x ?? 0)).toBeLessThan(2)
  })

  test('How it works names who started it, and how it stays right', async ({ page }) => {
    await openHome(page, 'tuesday')
    await page.getByTestId('how-we-keep-it-current').click()
    const sheet = page.getByRole('dialog', { name: 'How it works' })
    await expect(sheet).toContainText('Yaakov Hagler and Aviv Maman')
    // the points About has; the first, the daily check, only once one has run
    await expect(sheet).toContainText('Every listing says when it was last checked')
    await expect(sheet.getByRole('link', { name: 'Our story, on About' })).toBeVisible()
  })

  // Board site-alive-dec14, E then F4 (the user, Dec 14): three numbers flat
  // under Right now, each centred over its words, nothing between them.
  // Each opens its proof ("all buttons should be clickable to somewhere"):
  // places All places, checked today and the 30 days Activity's pages.
  // The numbers are stood in for, since the seed's nights aren't the fixed
  // day's; the real route's count is checked against the listings below.
  test('the guide’s numbers sit under Right now, centred, each opening its page', async ({ page }) => {
    await page.route(
      (url) => url.pathname === '/api/counts',
      (route) => (route.request().method() === 'GET' ? route.fulfill({ json: { ok: true, places: 163, checkedToday: { count: 81, night: '2026-10-16' }, changes: 71, linked: true } }) : route.fallback()),
    )
    const community = await openHome(page, 'tuesday')
    const counts = page.getByTestId('site-counts')
    await expect(counts).toContainText('163places')
    await expect(counts).toContainText('81validated today')
    await expect(counts).toContainText('71updates')
    // between Right now and the categories
    const y = async (id: string) => (await page.getByTestId(id).boundingBox())?.y ?? 0
    expect(await y('site-counts')).toBeGreaterThan(await y('right-now'))
    expect(await y('home-browse-list')).toBeGreaterThan(await y('site-counts'))
    // all three on one line, at a phone's width
    const tops = await counts.locator('> div > * > span:first-child').evaluateAll((cells) => cells.map((c) => Math.round(c.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)
    // each number centred over its words
    for (const cell of await counts.getByTestId('site-count').all()) {
      const [n, words] = await cell.locator('> span').evaluateAll((s) => s.map((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 }))
      expect(Math.abs(n - words)).toBeLessThan(2)
    }
    // a line above and below, none between
    const edges = await counts.evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopWidth, c.borderBottomWidth] })
    expect(edges).toEqual(['1px', '1px'])
    await expect(counts.getByRole('link')).toHaveCount(3)
    await expect(counts.getByRole('link', { name: /places/ })).toHaveAttribute('href', `/${community}/all`)
    await expect(counts.getByRole('link', { name: /validated today/ })).toHaveAttribute('href', `/${community}/changes/validated/2026-10-16`)
    await counts.getByRole('link', { name: /updates/ }).click()
    await expect(page).toHaveURL(new RegExp(`/${community}/changes$`))
  })

  test('without Activity on a tab, only places is a link; with nothing checked tonight, that number isn’t there', async ({ page }) => {
    await page.route(
      (url) => url.pathname === '/api/counts',
      (route) => (route.request().method() === 'GET' ? route.fulfill({ json: { ok: true, places: 163, checkedToday: null, changes: 71, linked: false } }) : route.fallback()),
    )
    await openHome(page, 'tuesday')
    const counts = page.getByTestId('site-counts')
    await expect(counts).toContainText('71updates')
    await expect(counts).not.toContainText('validated today')
    await expect(counts.getByRole('link')).toHaveCount(1)
    await expect(counts.getByRole('link')).toContainText('places')
  })


  test('About says how the guide stays right, in the contents too', async ({ page }) => {
    const community = await openHome(page, 'tuesday')
    await page.goto(`/${community}/about`)
    // The visible copy: until React swaps in the streamed page, a hidden
    // one is there too.
    const section = page.getByTestId('stays-right').filter({ visible: true })
    await expect(section.getByRole('heading', { name: 'How the guide stays right' })).toBeVisible()
    await expect(section).toContainText('Every listing says when it was last checked')
    await expect(section).toContainText('Something wrong? Open the place and tap Edit listing.')
    await expect(section).toContainText('A person reviews every change before it shows')
  })

  test('a Tuesday at lunchtime: what’s open, each to its page with Open now on; no candles, no minyan', async ({ page }) => {
    const community = await openHome(page, 'tuesday')
    const now = page.getByTestId('right-now')
    // Late-night-empty is possible in principle; at lunch the test project
    // has places with hours. If it ever doesn't, this says so.
    await expect(now, 'something in the guide is open at Tuesday lunchtime').toBeVisible()
    await expect(now).toHaveAttribute('data-moment', 'weekday')
    await expect(now.getByRole('heading')).toHaveText(/^Right now$/i)
    for (const href of await now.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      expect(href).toMatch(new RegExp(`^/${community}/[^/?]+\\?openNow=1$`))
    }
    for (const link of await now.getByRole('link').all()) await expect(link).toContainText(/\d+ open now/)
    await expect(page.getByTestId('today-candles')).toHaveCount(0)
    await expect(now).not.toContainText(/minyan|Mincha/i)
  })

  // The user, Dec 13 ("Let's do no boxes, no chevron. Let's have the
  // beginning of the icon on right now start at beginning of icon on
  // categories"; board home-aligned-dec13): Right now is lines on the page,
  // with no card, no lines between and no chevron; a category is its icon,
  // with no square behind it; and Right now's icons start where the first
  // column's do. Positional, so here and not in jsdom. Since board
  // site-alive-dec14 F (Dec 14) no line between the rows either: the
  // counts under them have one above and below.
  test('no boxes, no chevron, no lines between the rows, and Right now’s icons start under their heading', async ({ page }) => {
    await openHome(page, 'tuesday')
    const list = page.getByTestId('right-now').getByRole('list')
    await expect(list).toBeVisible()
    const look = await list.evaluate((ul) => {
      const css = getComputedStyle(ul)
      const rows = [...ul.querySelectorAll('a')]
      return {
        background: css.backgroundColor,
        outline: css.boxShadow,
        // Each row's lead is its icon or, since board right-now-photos-dec14
        // C (Dec 14), an open place's picture; nothing else is drawn.
        leads: rows.map((a) => a.querySelectorAll('[data-testid=right-now-icon], [data-testid=right-now-face]').length),
        svgs: rows.map((a) => a.querySelectorAll('svg').length - a.querySelectorAll('[data-testid=right-now-icon] svg').length),
        // The line a category page draws under each row (DirectoryList):
        // 1px, from where the words start (the user, Dec 13: "the landing
        // pages have lines… Home page feeling so bare"), between the rows
        // only, none under the last.
        lines: [...ul.children].map((li) => {
          const after = getComputedStyle(li, '::after')
          const name = li.querySelector('[data-testid=right-now-name]')!.getBoundingClientRect()
          return after.content === 'none' || after.display === 'none' ? null : { height: after.height, gap: Math.round(parseFloat(after.left) + li.getBoundingClientRect().left - name.left), colour: after.backgroundColor }
        }),
      }
    })
    expect(look.background, 'no card behind Right now').toBe('rgba(0, 0, 0, 0)')
    expect(look.outline, 'no outline round Right now').toBe('none')
    expect(look.leads.every((n) => n === 1), `an icon or a picture on every row: ${look.leads}`).toBe(true)
    expect(look.svgs.every((n) => n === 0), `nothing but the lead, no chevron: ${look.svgs}`).toBe(true)
    expect(look.lines.length, 'two rows or more on a Tuesday').toBeGreaterThan(1)
    expect(look.lines, 'no line under any row').toEqual(look.lines.map(() => null))
    expect(look.lines.at(-1), 'no line under the last row').toBeNull()
    // Each icon on a round circle of its colour (board home-colour-dec13b,
    // C). Right now's circle starts at the edge, under its heading, as a
    // category page's rows do (the user, Dec 13: "Just move them to 16px,
    // keep 52"); it had started where the first category's circle does.
    const tile = page.getByTestId('tile-icon').first()
    const circle = await tile.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, radius: getComputedStyle(el).borderTopLeftRadius }))
    expect(circle.bg, 'a circle behind a category').not.toBe('rgba(0, 0, 0, 0)')
    expect(parseFloat(circle.radius), 'round').toBeGreaterThanOrEqual(26)
    const heading = await page.getByTestId('right-now').getByRole('heading', { level: 2 }).boundingBox()
    const rowCircle = await list.locator('[data-testid=right-now-icon], [data-testid=right-now-face]').first().boundingBox()
    expect(Math.abs((rowCircle?.x ?? 0) - (heading?.x ?? 99)), `Right now's circle at ${rowCircle?.x}, its heading at ${heading?.x}`).toBeLessThanOrEqual(1)
  })

  // The user, Dec 13: "Explore by Category might be too close". Both
  // headings had the same 8px under them, but Right now's tall rows centred
  // their icon 24px down and the tiles started theirs 16px down. Now one
  // rhythm: each heading, the same gap, then its first icon.
  test('Right now and Explore by Category have the same gap under their headings', async ({ page }) => {
    await openHome(page, 'tuesday')
    const now = page.getByTestId('right-now')
    await expect(now.getByRole('list')).toBeVisible()
    const tiles = page.getByTestId('category-tiles')
    const gapUnder = async (section: import('@playwright/test').Locator, icon: import('@playwright/test').Locator) => {
      const h = await section.getByRole('heading', { level: 2 }).boundingBox()
      const i = await icon.boundingBox()
      return Math.round((i?.y ?? 0) - ((h?.y ?? 0) + (h?.height ?? 0)))
    }
    const underNow = await gapUnder(now, now.locator('[data-testid=right-now-icon], [data-testid=right-now-face]').first())
    const underTiles = await gapUnder(tiles, page.getByTestId('tile-icon').first())
    expect(Math.abs(underNow - underTiles), `under Right now ${underNow}px, under Explore by Category ${underTiles}px`).toBeLessThanOrEqual(2)
    expect(underNow, 'not loose').toBeLessThanOrEqual(22)
    // Measured to the circle since board home-colour-dec13b (C, Dec 13):
    // its edge is 12px under each heading, where the bare icon was 16px.
    expect(underTiles, 'not cramped').toBeGreaterThanOrEqual(10)
  })

  // Board K1c (Nov 11): Right now sits close under the search. The
  // computer's spacing between its card rows used to collapse through the
  // phone's empty copies of them into 72px of nothing here. Board Q1
  // (Nov 14): Try asking waits for a tap into the box, so at rest Right now
  // sits under the box itself.
  test('Right now sits close under the search, with no empty gap', async ({ page }) => {
    await openHome(page, 'tuesday')
    const now = page.getByTestId('right-now')
    await expect(now).toBeVisible()
    await expect(page.getByTestId('search-prompts').filter({ visible: true }).getByRole('button')).toHaveCount(0)
    const box = await page.getByRole('textbox', { name: 'Search resources' }).filter({ visible: true }).first().locator('xpath=..').boundingBox()
    const top = await now.boundingBox()
    const gap = (top?.y ?? 0) - ((box?.y ?? 0) + (box?.height ?? 0))
    expect(gap, `the gap between the search box and Right now is ${gap}px`).toBeLessThanOrEqual(32)
    expect(gap).toBeGreaterThanOrEqual(8)
  })

  // The user, Nov 14: in Safari a gap under Feedback · About · Privacy,
  // none in the app added to the home screen. The page left a flat 96px
  // for a 58px tab bar, which only the home-screen app's 34px safe area
  // filled. Chromium, like Safari, has no safe area here, so this is
  // Safari's case: the footer ends just above the bar, as close as the
  // home-screen app had it (4px of air past the bar; 14px read as high).
  test('the footer ends just above the tab bar, no empty band', async ({ page }) => {
    await openHome(page, 'tuesday')
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const privacy = page.getByRole('link', { name: 'Privacy', exact: true }).filter({ visible: true }).last()
    await expect(privacy).toBeVisible()
    await expect(async () => {
      const link = await privacy.boundingBox()
      const bar = await page.getByRole('navigation', { name: 'Primary' }).boundingBox()
      const gap = (bar?.y ?? 0) - ((link?.y ?? 0) + (link?.height ?? 0))
      expect(gap, `the footer's last link ends ${gap}px above the tab bar`).toBeLessThanOrEqual(16)
      expect(gap).toBeGreaterThanOrEqual(0)
    }).toPass({ timeout: 5_000 })
  })

  // The user, Dec 14: "drop on phone". Tapping the box opens the search
  // screen; Try asking used to flash under the box on the way there.
  test('tapping the box goes straight to the search screen, no Try asking', async ({ page }) => {
    await openHome(page, 'tuesday')
    // The computer's row is in the page too, hidden on a phone.
    const prompts = page.getByTestId('search-prompts').filter({ visible: true })
    await expect(prompts).toHaveCount(0)
    await page.getByRole('textbox', { name: 'Search resources' }).filter({ visible: true }).first().click()
    await expect(page.getByTestId('search-screen')).toBeVisible()
    await expect(prompts).toHaveCount(0)
  })

  test('Friday afternoon: the candles card with the eruvim on it, and nothing “open now”', async ({ page, request }) => {
    const community = await openHome(page, 'friday')
    const now = page.getByTestId('right-now')
    await expect(now).toHaveAttribute('data-moment', 'erev')
    const card = page.getByTestId('today-candles')
    await expect(card).toContainText('Candles 6:01 PM')
    // The eruvim, before Shabbos: the answer on the card, in place of a
    // button to the Eruv page (Oct 17), and the way there. It went missing
    // once, when Right now was only told about categories with a tile of
    // their own id.
    const eruvPage = await statusPage(request, community)
    if (eruvPage) {
      const eruv = card.getByTestId('today-eruv')
      await expect(eruv).toHaveText(/^Eruvim\s*2 up\s*1 by phone$/)
      await expect(eruv).toHaveAttribute('href', `/${community}/${eruvPage.id}`)
      await expect(card.getByRole('link', { name: 'Eruv', exact: true })).toHaveCount(0)
    }
    await expect(now).not.toContainText('open now')
  })

  // The user, Oct 28: an answer per item, not the one store that has them
  // all. Board U3f (Nov 14): Shabbos shopping, a button per item, each
  // opening its stores with Has and Open now on; the card's number is how
  // many stores open now have any of them, so no item's list is longer.
  test('Friday afternoon: Shabbos shopping, a button per item opening the stores open now that have it', async ({ page }) => {
    const community = await openHome(page, 'friday')
    await expect(page.getByTestId('today-candles')).toBeVisible()
    const card = page.getByTestId('shabbos-shopping')
    const buttons = card.getByRole('link')
    needs((await buttons.count()) > 0, 'no store in the test project lists a Shabbos shopping item')
    for (const link of await buttons.all()) {
      await expect(link).toHaveAttribute('href', new RegExp(`^/${community}/[^/?]+\\?openNow=1&has_[^=&]+=[^&]+$`))
    }
    const stores = Number((await card.textContent())!.match(/(\d+) stores? open/)![1])
    const first = buttons.first()
    const href = (await first.getAttribute('href'))!
    await first.click()
    await expect(page).toHaveURL(href)
    const rows = page.getByTestId('directory-row').filter({ visible: true })
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeLessThanOrEqual(stores)
  })

  test('Shabbos: the card says when it ends; nothing to buy and nothing open', async ({ page }) => {
    await openHome(page, 'shabbos')
    await expect(page.getByTestId('right-now')).toHaveAttribute('data-moment', 'shabbos')
    await expect(page.getByTestId('today-candles')).toContainText('Havdalah 6:59 PM')
    await expect(page.getByTestId('shabbos-shopping')).toHaveCount(0)
    await expect(page.getByTestId('right-now')).not.toContainText('open now')
  })

  // The user, Oct 20: "Candle Lighting & Zmanim" came out "Candle Lighting
  // &…", the one word that says what else is there cut off. A tile shows its
  // whole name. Checked on every tile, and on one given that name, since
  // the test project's own names may all be short.
  test('every tile shows its whole name, a long one too', async ({ page }) => {
    // An iPhone's width, not the Pixel 7's wider 412px, where it fit.
    await page.setViewportSize({ width: 375, height: 812 })
    await openHome(page, 'tuesday')
    const names = page.getByTestId('category-tiles').getByTestId('tile-name')
    await expect(names.first()).toBeVisible()
    await names.first().evaluate((el) => (el.textContent = 'Candle Lighting & Zmanim'))
    const cut = await names.evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent))
    expect(cut, 'tiles whose name is cut off').toEqual([])
  })

  test('the categories four across, each a link to its page, none left out, no headings', async ({ page, request }) => {
    const community = await openHome(page, 'tuesday')
    const tiles = page.getByTestId('category-tiles')
    await expect(tiles.getByRole('listitem').first()).toBeVisible()
    // No group headings (the user, Oct 17), and no "Also:" line. One
    // heading: the small label over the tiles (board K1c, Nov 11).
    await expect(tiles.getByRole('heading')).toHaveText(['Explore by category'])
    await expect(tiles).not.toContainText('Also:')
    // Every category with a page has its tile.
    const hrefs = await tiles.getByRole('listitem').getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
    for (const href of hrefs) expect(href).toMatch(new RegExp(`^/${community}/`))
    const listing = (await categories(request, community)).filter((c) => c.kind === 'listing')
    for (const c of listing) expect(hrefs).toContain(`/${community}/${c.id}`)
    // Four to a row (board H2b, Dec 12; one to a row that morning).
    const tops = await tiles.getByRole('listitem').evaluateAll((lis) => lis.slice(0, 5).map((li) => Math.round(li.getBoundingClientRect().top)))
    expect(new Set(tops.slice(0, 4)).size).toBe(1)
    expect(tops[4]).toBeGreaterThan(tops[0]!)
    // Most places first, as the computer's grid (the user, Oct 17), by the
    // API's own counts, since a tile shows no number (the user, Oct 17).
    // The first tile is the biggest category: its name, and no number.
    await expect(tiles.getByRole('listitem').first()).not.toContainText(/\d/)
    const counts = await listingCounts(request, community)
    const shown = hrefs.map((h) => h!.split('/').at(-1)!).filter((id) => id in counts).map((id) => counts[id])
    expect(shown.length).toBeGreaterThan(1)
    expect(shown).toEqual([...shown].sort((a, b) => b - a))
  })

  // One search box on a phone (Oct 17): the home's had stayed the old pill
  // while every category page had the blue-edged box.
  test('the search box looks like a category page’s', async ({ page, request }) => {
    const community = await openHome(page, 'tuesday')
    const look = (box: import('@playwright/test').Locator) =>
      box.evaluate((input) => {
        const frame = input.parentElement!
        const st = getComputedStyle(frame)
        return { border: st.borderTopColor, width: st.borderTopWidth, radius: st.borderTopLeftRadius, height: Math.round(frame.getBoundingClientRect().height), icon: getComputedStyle(frame.querySelector('svg')!).color }
      })
    const home = await look(page.getByRole('textbox', { name: 'Search resources' }).filter({ visible: true }))
    const category = (await categories(request, community)).find((c) => c.kind === 'listing')!
    await page.goto(`/${community}/${category.id}`)
    // Retried: read while the page swaps in the phone's layout, the box is
    // a detached one and every style comes back empty.
    await expect.poll(() => look(page.getByRole('searchbox').filter({ visible: true }).first())).toEqual(home)
  })
})

// The computer has a Right now of its own since board U1 (Nov 14), wide,
// under Explore; the phone's stays hidden.
test('on a computer, none of the phone’s: the photo band home, Right now its own wide one', { tag: '@desktop' }, async ({ page }) => {
  await openHome(page, 'tuesday')
  await expect(page.getByTestId('home-title')).toBeHidden()
  await expect(page.getByTestId('category-tiles')).toBeHidden()
  await expect(page.locator('[data-testid="right-now"]:not([data-wide])')).toBeHidden()
  await expect(page.locator('[data-testid="right-now"][data-wide]')).toBeVisible()
})
