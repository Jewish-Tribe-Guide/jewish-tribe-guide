import { expect, test } from '@playwright/test'
import { categories, categoryWithListings, categoryWithMapPoints, defaultCommunity, serverMarkup, ready, needs, statusPage } from './helpers'

// zmanim — see FIXED_VIEW_KINDS in src/lib/routes.ts. Kept in sync by
// hand rather than imported: these are the literal strings the home screen's
// cards link to (src/components/home/sections.tsx), and the point of this
// test is that those two independent places still agree. routes.test.ts
// fails when they don't (hospitals stayed here a month after its view went,
// unnoticed because the test skipped).
const FIXED_VIEW_KINDS: Record<string, string> = { zmanim: 'zmanim' }

// The routing migration — every screen getting its own URL — was the largest
// change this codebase has had and had no automated coverage. These are the
// properties that were true only because someone clicked through once.

test.describe('URLs', () => {
  test('"/" redirects to a real community', async ({ page }) => {
    const response = await page.goto('/')

    expect(response?.status()).toBe(200)
    await expect(page).toHaveURL(/\/[a-z0-9-]+$/)
    // Not still sitting on "/", which is what the old single-URL site did.
    expect(new URL(page.url()).pathname).not.toBe('/')
  })

  // These use the API request context rather than a page, because the point is
  // what happens WITHOUT a browser: this regressed to a 200 plus a JavaScript
  // redirect, which a crawler or a WhatsApp link preview would never follow.
  // "/" is the most-linked URL a site has.
  test('"/" is a real HTTP redirect, not a client-side one', async ({ request }) => {
    const res = await request.get('/', { maxRedirects: 0 })

    // Temporary: it depends on the remembered community (see proxy.ts).
    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toMatch(/\/[a-z0-9-]+$/)
  })

  test('"/" keeps the query string through the redirect', async ({ request }) => {
    // The admin's preview frame relies on this; a dropped param fails silently.
    const res = await request.get('/?preview=1', { maxRedirects: 0 })

    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toContain('?preview=1')
  })

  test('a remembered community is honoured, and a malformed one is not', async ({ request }) => {
    const remembered = await request.get('/', {
      maxRedirects: 0,
      headers: { cookie: 'jpc_community=baltimore' },
    })
    expect(remembered.headers()['location']).toMatch(/\/baltimore$/)

    // The cookie value lands in a redirect path before any routing runs, so a
    // traversal attempt must fall back rather than be echoed.
    const hostile = await request.get('/', {
      maxRedirects: 0,
      headers: { cookie: 'jpc_community=../../etc/passwd' },
    })
    expect(hostile.headers()['location']).not.toContain('etc/passwd')
    expect(hostile.headers()['location']).toMatch(/\/[a-z0-9-]+$/)
  })

  test('a category directory has its own shareable URL', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)

    await page.goto(`/${community}/${category.id}`)

    await expect(page).toHaveURL(`/${community}/${category.id}`)
    await expect(page.getByRole('heading', { name: category.pluralLabel })).toBeVisible()
  })

  test('a category URL opened cold shows the same thing as one navigated to', async ({
    page,
    request,
  }) => {
    // The point of real URLs: a link sent to someone else works. This is the
    // case the old history.state approach could not do at all.
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)

    await page.goto(`/${community}/${category.id}`)
    const direct = await page.getByRole('heading', { name: category.pluralLabel }).textContent()

    await page.goto(`/${community}`)
    await page.goto(`/${community}/${category.id}`)
    const navigated = await page.getByRole('heading', { name: category.pluralLabel }).textContent()

    expect(direct).toBe(navigated)
  })

  test('the browser back button leaves a category', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)

    await page.goto(`/${community}`)
    await page.goto(`/${community}/${category.id}`)
    await page.goBack()

    await expect(page).toHaveURL(`/${community}`)
  })

  test('the page title names the category, for link previews', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithListings(request, community)

    await page.goto(`/${community}/${category.id}`)

    // Shared links land in WhatsApp far more often than a browser address bar.
    // As a literal: a label can hold "(" or "." (a test category renamed to
    // "Seed (focus refresh 23157)" broke this once).
    await expect(page).toHaveTitle(new RegExp(category.pluralLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  })

  test('an unknown slug 404s instead of rendering an empty page', async ({ page }) => {
    const community = await defaultCommunity(page)

    const response = await page.goto(`/${community}/not-a-real-category`)

    // The old site had no way to express this: an unrecognised view rendered
    // an empty state with a 200, which is what crawlers saw too.
    expect(response?.status()).toBe(404)
  })

  test('an unknown community 404s rather than silently serving the default', async ({ page }) => {
    const response = await page.goto('/not-a-real-community')

    expect(response?.status()).toBe(404)
  })

  test('a 404 under a known community offers a way back into it, not just "/"', async ({ page }) => {
    // Before this, the 404 page's only link was "Go home" → "/", which for a
    // non-default community lands somewhere else entirely. This resolves the
    // attempted slug client-side against /api/communities (not-found.tsx gets
    // no params to do it server-side) and, when it matches, offers a link
    // back into that same community instead of a generic escape hatch.
    const community = await defaultCommunity(page)

    await page.goto(`/${community}/not-a-real-category`)

    await expect(page.locator(`a[href="/${community}"]`)).toBeVisible()
    await expect(page.locator(`a[href="/${community}/map"]`)).toBeVisible()
  })

  test('a 404 for an unknown community only offers the generic home link', async ({ page }) => {
    await page.goto('/not-a-real-community')

    await expect(page.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
    await expect(page.locator('a[href="/not-a-real-community"]')).toHaveCount(0)
  })

  // A map link that names a place opens on it, on a phone too: a hotel's
  // "See them on the map" (Oct 6). It used to be lost on a phone, where the
  // map learns it's a phone a render after it tried to open the place.
  test('a map link naming a place opens on that place', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const { category } = await categoryWithMapPoints(request, community)
    const res = await request.get(`/api/resources?category=${category.id}&community=${community}`)
    const place = ((await res.json()).resources as { id: string; name: string; geo?: unknown }[]).find((r) => r.geo)!

    await page.goto(`/${community}/map?cat=${category.id}&place=${place.id}`)
    await ready(page)

    await expect(page.getByTestId('listing-view').getByRole('heading', { name: place.name }).first()).toBeVisible({ timeout: 10_000 })
    // That link names the place by its long id, as every Map link did
    // until Dec 30. It still opens, and the address then says the place
    // the way the place's own address does (the owner: "instead of the
    // name of the place like we have in category landing page").
    await expect.poll(() => new URL(page.url()).searchParams.get('place')).toMatch(/^[a-z0-9-]+-[0-9a-f]{6}$/)
    const readable = new URL(page.url()).searchParams.get('place')!
    expect(readable).not.toBe(place.id)

    // And a link by that readable name opens the same place.
    await page.goto(`/${community}/map?cat=${category.id}&place=${readable}`)
    await ready(page)
    await expect(page.getByTestId('listing-view').getByRole('heading', { name: place.name }).first()).toBeVisible({ timeout: 10_000 })
    expect(new URL(page.url()).searchParams.get('place')).toBe(readable)
  })

  test('the map carries its filters in the URL', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    // Needs a category that actually plots pins (categoryWithListings would
    // just as happily pick one with real listings but no addresses at all —
    // see categoryWithMapPoints' own doc comment).
    const { category } = await categoryWithMapPoints(request, community)

    await page.goto(`/${community}/map?cat=${category.id}&open=1`)

    // Not an exact-URL match: `open=1` seeds the map's search text as "open
    // now" (see ResourceMapView's `initialQueryText`), which is a real
    // `committedQuery` — and committing a query that narrows the result set
    // to exactly one match auto-opens that place's card (Google-Maps-style,
    // see the effect gated on `searchActive` there), appending its own
    // `place=<id>` to the URL. Whether that happens here depends on how many
    // of this category's listings are open *right now*, which genuinely
    // varies by wall-clock time — not a bug, but incompatible with asserting
    // the URL string exactly. Assert the params this test actually cares
    // about instead.
    const url = new URL(page.url())
    expect(url.pathname).toBe(`/${community}/map`)
    expect(url.searchParams.get('cat')).toBe(category.id)
    expect(url.searchParams.get('open')).toBe('1')
    // The chip for that category reads as selected, i.e. the params were
    // actually applied rather than just preserved in the address bar. The
    // chip row only renders once the map's own resource fetch resolves (see
    // ResourceMapView's `allPoints`/`options`), so this is slower under CI's
    // shared runners than the default 5s assert timeout reliably covers —
    // seen failing there, never locally. Same treatment as the async-fetch
    // assertions in offline.spec.ts.
    await expect(page.getByRole('button', { name: new RegExp(category.pluralLabel) }).first()).toBeVisible({
      timeout: 10_000,
    })
  })

  test('reserved screens are not treated as categories', async ({ page }) => {
    const community = await defaultCommunity(page)

    for (const screen of ['map', 'you']) {
      const response = await page.goto(`/${community}/${screen}`)
      expect(response?.status(), `/${community}/${screen} should be a real screen`).toBe(200)
    }
  })

  // Feedback was a page with a form of its own until Dec 24; Tell us takes
  // its notes. A saved link lands on the home, not on a 404 or on a
  // category called "feedback".
  test('the old Feedback address goes to the home', async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}/feedback`)
    await expect(page).toHaveURL(new RegExp(`/${community}/?$`))
    await ready(page)
  })

  // The regression this guards: Hospitals/Eruv Information/Zmanim & Shabbos
  // are opened by a card that links to a fixed word (/eruv), but the category
  // that gates them is created with a human-readable label whose slug can be
  // anything ("Eruv Information" → eruv-information). Before FIXED_VIEW_KINDS,
  // the route only knew how to resolve a slug that matched a category's own
  // id — so the card's fixed link 404'd for any label that didn't happen to
  // slugify back to the literal word. Reproduced by clicking the actual card
  // in a browser, not just hitting the URL.
  for (const [slug, kind] of Object.entries(FIXED_VIEW_KINDS)) {
    test(`the fixed "${slug}" view resolves at its own URL, whatever its category is named`, async ({
      page,
      request,
    }) => {
      const community = await defaultCommunity(page)
      const category = (await categories(request, community)).find((c) => c.kind === kind)
      needs(category, `no ${kind}-kind category configured for ${community}`)
      if (!category) return

      const response = await page.goto(`/${community}/${slug}`)
      expect(response?.status(), `/${community}/${slug}`).toBe(200)
      // Hospitals, Eruv Information and Zmanim & Shabbos are three differently
      // shaped screens (a picker, a status list, a data card), so there's no
      // one piece of copy all three share — except that a broken resolution
      // falls through to FindResources' generic "isn't available" fallback
      // (see the unknown-view branch at the bottom of that file). Its absence
      // is the assertion that generalizes.
      await expect(page.getByText(/isn.t available/i)).toHaveCount(0)
    })
  }

  // Since Nov 30 (tracker 110) the Eruv page is an ordinary category page at
  // its own id. /eruv, linked from WhatsApp and old bookmarks, still leads
  // to it (SHORT_ADDRESSES in routes.ts: the first page with a Status field).
  test('the short /eruv address leads to the Eruv page', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const eruv = await statusPage(request, community)
    needs(eruv, `no page with a Status field for ${community}`)
    if (!eruv) return
    const response = await page.goto(`/${community}/eruv`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: eruv.pluralLabel })).toBeVisible()
  })

  test('the card that opens the Eruv page links to the page’s own address', async ({
    page,
    request,
  }) => {
    const community = await defaultCommunity(page)
    const eruv = await statusPage(request, community)
    needs(eruv, `no page with a Status field for ${community}`)
    if (!eruv) return

    // The home screen has the full category index — desktop's "Browse
    // everything" grid, mobile's own grid inline — so it's where this tile
    // lives now that there's no separate All Categories page.
    await page.goto(`/${community}`)
    await ready(page)
    // Desktop's grid caps at a handful of tiles behind a trailing "All
    // categories" tile (see CategoryTileRow) — a low-listing-count category like eruv
    // can easily land behind it, so expand first if there's anything to
    // expand. `.click()`'s own actionability wait covers the category data
    // still loading; the `catch` covers there being no "All categories" button at all
    // — mobile's own grid (CardGrid) has no such cap and renders none, and
    // a community with 9 or fewer categories never shows one either.
    // Scoped to the browse card specifically — HeaderNav's own "More" menu
    // (desktop nav overflow) also matches a bare /More/ name and would
    // otherwise make this a strict-mode violation.
    await page
      .getByTestId('browse-everything-card')
      .getByRole('button', { name: 'All categories' })
      .click({ timeout: 5000 })
      .catch(() => {})
    // A real <a>, not a <button> — see sections.tsx's CardDef.href, added so
    // cmd/ctrl/middle-click "open in new tab" works on these tiles, which a
    // click handler alone never supports regardless of what it navigates to.
    await page.getByRole('link', { name: eruv.pluralLabel }).first().click()

    await expect(page).toHaveURL(`/${community}/${eruv.id}`)
  })

  test('the privacy policy is a real, server-rendered page under its own community', async ({ page, request }) => {
    const community = await defaultCommunity(page)
    const res = await request.get(`/${community}/privacy`)
    expect(res.status()).toBe(200)
    // Assert the page rendered its own body, not that it contains a
    // particular phrase: the title and the section headings are admin-edited
    // content, and hardcoding either is how this file broke once already.
    // A server-rendered <h1> with text in it is the actual claim.
    expect(serverMarkup(await res.text())).toMatch(/<h1[^>]*>\s*\S/)
  })

  // The reachability guarantee that actually matters, and the one that was
  // broken: SiteChrome renders the footer on desktop only, so for as long as
  // the footer held the only /privacy link in the app, a phone visitor typing
  // their email into a form had no route to the policy at all. PrivacyNote
  // put the link at the point of collection instead — which is better
  // placement on every device, and is the reason the footer staying
  // desktop-only is now a layout choice rather than a hole. Deliberately not
  // skipped on mobile: mobile is the case this exists for.
  // It opened the Feedback page until Dec 24, when that page went; a
  // phone's own way to the policy is the foot of the home.
  test('the privacy policy is reachable on a phone, from the foot of the home', { tag: '@mobile' }, async ({ page }) => {
    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)

    const link = page.getByRole('navigation', { name: 'About the guide' }).getByRole('link', { name: /privacy/i })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', `/${community}/privacy`)
  })

  test('the privacy policy is linked from the side column', { tag: '@desktop' }, async ({ page }) => {
    // Desktop-only by design — a phone here is an app shell with a bottom tab
    // bar, and a document footer under one reads as a website. Mobile reaches
    // the policy through PrivacyNote instead (see the test above), which is
    // why it runs on the computer only rather than being a hole.

    const community = await defaultCommunity(page)
    await page.goto(`/${community}`)
    await ready(page)
    await page.locator('[data-side-column]').getByRole('link', { name: 'Privacy' }).click()

    await expect(page).toHaveURL(`/${community}/privacy`)
    // By level, not by name. This asserted `name: 'Privacy Policy'` until an
    // admin renamed the page to "Privacy Policy and Terms of Use" and gave
    // its body a "Privacy Policy" section — getByRole matches accessible
    // names on substring, so one heading became two and the test died on a
    // strict-mode violation. Nothing was broken; the page had been edited.
    // AGENTS.md says to derive expectations from the running app rather than
    // hardcode content, and a page title is content.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  // The admin's Eruvim tab became part of Category pages' Eruv row
  // (Oct 22): an old link or bookmark lands there, before anything renders.
  test('the old admin Eruvim tab goes to Category pages', async ({ request }) => {
    const res = await request.get('/philly/admin/eruvim', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toBe('/philly/admin/category-pages')
  })

  // Read questions became part of To do's searches (Oct 29); what's left of
  // it, the taught words, is on Searches.
  test('the old admin Read questions tab goes to Searches', async ({ request }) => {
    const res = await request.get('/philly/admin/questions', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(res.headers()['location']).toBe('/philly/admin/searches')
  })
})
