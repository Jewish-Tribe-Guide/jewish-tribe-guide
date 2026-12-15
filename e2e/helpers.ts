import { expect, test, type Locator, type Page, type APIRequestContext } from '@playwright/test'
import { ACTION_TILES, listingActions } from '../src/lib/listingView'
import { minyanimPage } from '../src/lib/davening'
import { statusPages, type CategoryConfig } from '../src/lib/categories'
import type { DirectoryResource } from '../src/types'
import { madeByTests } from './testMadePages'

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers.
//
// Everything here derives what to expect from the running app rather than
// hardcoding it. This is a content-driven site: an admin can rename "Grocery
// Stores", add a community, or archive the last listing in a category. A test
// asserting on "ACME Markets" would fail on a content edit rather than on a
// regression, and a suite that cries wolf gets ignored.
// ─────────────────────────────────────────────────────────────────────────────

/** For a test that needs something in the data: a shul with usual Shabbos
 *  times, a listing with an item. `why` says what's missing, as a skip
 *  would. CI's required e2e runs on the committed seed (supabase/seed, plus
 *  scripts/seed-test-fixtures.sql), which has it, so there a missing one
 *  fails rather than switching the test off unseen (E2E_SEEDED, set by
 *  ci.yml). Against real data (e2e-prod-smoke, or dev locally) it skips:
 *  an admin may have removed the last one. `src/test/e2eSkips.test.ts`
 *  holds every data-dependent skip in e2e/ to this. */
export function needs<T>(found: T, why: string): asserts found is NonNullable<T> {
  if (process.env.E2E_SEEDED) expect(found, `${why}, on the seed (scripts/seed-test-fixtures.sql adds what it lacks)`).toBeTruthy()
  else test.skip(!found, why)
}

// Every content read below goes through this rather than `request.get`
// directly.
//
// These calls are FIXTURES — "which category has an Hours field", "which one
// has listings" — not the behaviour under test. Playwright charges them to
// the same budget as the assertions, and both an API request and a test
// default to 30s, so a single contended read cannot be absorbed by either:
// the request gives up at exactly the moment the test would have.
//
// That is the CI failure this exists for. `mobile.spec.ts`'s hours-editor
// test timed out inside categoryWithHoursField on GET /api/categories — a URL
// warmup.setup.ts had already fetched, so not a cold cache — while 158 tests
// around it passed and the whole local run passed 159/159. What is left is
// CPU contention: `next start` on a two-core runner, serving three parallel
// workers, can queue even a warm read past 30s.
//
// So the request gets its own explicit budget, and playwright.config.ts's
// test timeout sits above it. A dead endpoint still fails, and fails with the
// URL named, rather than as an opaque whole-test timeout. Same reasoning
// warmup.setup.ts already applies to the cold read — this covers the
// contended one, which warming cannot.
const API_TIMEOUT = 45_000

function budgetedGet(request: APIRequestContext, url: string) {
  return request.get(url, { timeout: API_TIMEOUT })
}

async function apiGet(request: APIRequestContext, url: string): Promise<Record<string, unknown>> {
  const res = await budgetedGet(request, url)
  if (!res.ok()) throw new Error(`GET ${url} returned ${res.status()}`)
  return (await res.json()) as Record<string, unknown>
}

/** Opens later pages in this tab with the settings given, the way the
 *  admin's Preview does: a draft in sessionStorage, read only when the URL
 *  has ?preview=1. Never a save, so it writes nothing. Load the page with
 *  `?preview=1` after calling this. `withSections` changes the home's
 *  sections the same way. */
export async function previewSettings(
  page: Page,
  community: string,
  overrides: Record<string, unknown>,
  withSections: (sections: Record<string, unknown>[]) => Record<string, unknown>[] = (s) => s,
): Promise<void> {
  const { settings } = (await apiGet(page.request, `/api/site-settings?community=${community}`)) as { settings: Record<string, unknown> }
  const { sections: saved } = (await apiGet(page.request, `/api/home-sections?community=${community}`)) as { sections: Record<string, unknown>[] }
  const sections = withSections(saved)
  await page.addInitScript((value) => {
    try {
      sessionStorage.setItem('jpc:adminPreviewDraft', value)
    } catch {
      // about:blank has no storage; the page itself does.
    }
  }, JSON.stringify({ settings: { ...settings, ...overrides }, sections }))
}

/** The community slug the site redirects "/" to. */
export async function defaultCommunity(page: Page): Promise<string> {
  const response = await page.goto('/')
  if (!response) throw new Error('No response for "/"')
  const slug = new URL(page.url()).pathname.split('/').filter(Boolean)[0]
  if (!slug) throw new Error(`"/" did not redirect to a community (landed on ${page.url()})`)
  return slug
}

/** The same slug, found by following the redirect outside the browser. For a
 *  test measuring what a page load downloads, that load has to be the
 *  browser's first: a visit to the home page beforehand registers the service
 *  worker, which can then take control halfway through the measured load and
 *  fetch every script a second time (see e2e/budgets.spec.ts). */
export async function defaultCommunitySlug(request: APIRequestContext): Promise<string> {
  const res = await budgetedGet(request, '/')
  const slug = new URL(res.url()).pathname.split('/').filter(Boolean)[0]
  if (!slug) throw new Error(`"/" did not redirect to a community (landed on ${res.url()})`)
  return slug
}

export type Category = {
  id: string
  label: string
  pluralLabel: string
  kind: string
  /** False when the category collects no address at all (WhatsApp groups,
   *  Cemetery). Those aren't distance-based, so nothing measures or prompts
   *  for a location on them — see ResourceLoader's `addressPrompt`. */
  hasAddress?: boolean
}

/** Every category for a community, straight from the app's own API. */
export async function categories(request: APIRequestContext, community: string): Promise<Category[]> {
  const body = await apiGet(request, `/api/categories?community=${community}`)
  if (!body.ok) throw new Error('Could not read categories')
  // Never one a test made (e2e/testMadePages.ts): every test here picks
  // from this list, and a page a test beside it is renaming fails whichever
  // test picked it (PR 389's CI, Nov 16).
  return (body.categories as Category[]).filter((c) => !madeByTests(c))
}

/** The page the site treats as the eruv page, by the app's own rule
 *  (statusPages): the first live page of places with a Status field.
 *  Never by kind or name: since Nov 30 (tracker 110) there is no eruv
 *  kind, and a page made from scratch with a Status field is one. */
export async function statusPage(request: APIRequestContext, community: string): Promise<Category | undefined> {
  const all = (await categories(request, community)) as (Category & Pick<CategoryConfig, 'detailFields' | 'active'>)[]
  return statusPages(all.map((c) => ({ ...c, kind: c.kind as CategoryConfig['kind'], detailFields: c.detailFields ?? [] })))[0]
}

/** The page Minyanim by time opens on, by the app's own rule
 *  (minyanimPage): of the listing pages with a minyanim field, the one
 *  whose places carry the most minyanim. Not just the first with the
 *  field: any page can be given it, and the test project's Food was. */
export async function minyanimCategory(request: APIRequestContext, community: string): Promise<Category | undefined> {
  const all = (await categories(request, community)) as (Category & { detailFields?: { key: string; type: string }[] })[]
  const withField = all.filter((c) => c.kind === 'listing' && (c.detailFields ?? []).some((f) => f.type === 'minyanim'))
  const listings: ({ category: string } & Record<string, unknown>)[] = []
  for (const c of withField) {
    const body = await apiGet(request, `/api/resources?category=${c.id}&community=${community}`)
    if (body.ok) listings.push(...(body.resources as ({ category: string } & Record<string, unknown>)[]))
  }
  return minyanimPage(withField.map((c) => ({ ...c, detailFields: c.detailFields ?? [] })), listings)
}

/** A listing-kind category that actually has listings, so directory tests
 *  exercise a populated page rather than an empty state. */
export async function categoryWithListings(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category; count: number }> {
  const all = await categories(request, community)
  for (const category of all.filter((c) => c.kind === 'listing')) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    if (body.ok && (body.resources as unknown[]).length > 0) {
      return { category, count: (body.resources as unknown[]).length }
    }
  }
  throw new Error('No listing category has any listings — cannot test a populated directory')
}

/** A listing whose opened view has its full row of action tiles before Save
 *  and Share (listingActions in src/lib/listingView.ts, which stops at
 *  ACTION_TILES). For
 *  anything about how that row is laid out at its fullest; a listing with
 *  fewer never spread across the width anyway. Asked of listingActions
 *  itself: counting address, phone and links here went stale once a
 *  delivery listing stopped showing Directions. */
export async function listingWithFullActions(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category; item: { id: string; name: string } }> {
  const all = await categories(request, community)
  for (const category of all.filter((c) => c.kind === 'listing')) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    if (!body.ok) continue
    for (const item of body.resources as DirectoryResource[]) {
      if (listingActions(item, category as unknown as CategoryConfig).buttons.length === ACTION_TILES) return { category, item: { id: String(item.id), name: String(item.name) } }
    }
  }
  throw new Error(`No listing has ${ACTION_TILES} action tiles`)
}

/** A listing-kind category that is actually distance-based — `hasAddress` is
 *  not false — and has listings. For anything asserting on distances or the
 *  location prompt, neither of which exists on a category that collects no
 *  address.
 *
 *  categoryWithListings is NOT a substitute: it returns the first category
 *  with any listings at all, and in the real community that is `cemetery`,
 *  which has hasAddress false. A distance test built on it finds nothing and
 *  fails, having exercised the wrong category — the same trap
 *  categoryWithMapPoints below was added for. It has now caught two tests. */
export async function categoryWithDistances(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category; count: number }> {
  const all = await categories(request, community)
  for (const category of all.filter((c) => c.kind === 'listing' && c.hasAddress !== false)) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    const resources = (body.resources ?? []) as unknown[]
    if (body.ok && resources.length > 0) return { category, count: resources.length }
  }
  throw new Error('No distance-based listing category has any listings')
}

/** A distance-based category with at least one listing that has map
 *  coordinates — what a distance needs. categoryWithDistances only checks
 *  there are listings, and the first category with any may have none
 *  geocoded. */
export async function categoryWithGeocodedListings(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category }> {
  const all = await categories(request, community)
  for (const category of all.filter((c) => c.kind === 'listing' && c.hasAddress !== false)) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    const resources = (body.resources ?? []) as { geo?: { lat: number; lng: number } | null }[]
    if (body.ok && resources.some((r) => r.geo)) return { category }
  }
  throw new Error('No distance-based listing category has a geocoded listing')
}

/** A listing-kind category with an Hours-type field and at least one real
 *  listing, plus that listing itself — for tests that need to open the edit
 *  form's Hours editor on a real listing rather than an empty one. */
export async function categoryWithHoursField(
  request: APIRequestContext,
  community: string,
  /** `longest`: the one with the most fields first, the longest editor,
   *  for a test that needs to scroll it. `also`: only one that has a field
   *  of this type too, outside a mikvah-style section. */
  { longest = false, also }: { longest?: boolean; also?: string } = {},
): Promise<{ category: Category; item: { id: string; name: string } }> {
  // Via categories() rather than its own inline fetch — this used to duplicate
  // that call, and the duplicate is the line CI timed out on.
  const all = (await categories(request, community)) as (Category & {
    detailFields?: { type: string; audienceKey?: string }[]
  })[]
  const withHours = all.filter(
    (c) =>
      c.kind === 'listing' &&
      c.detailFields?.some((f) => f.type === 'hours') &&
      (!also || c.detailFields?.some((f) => f.type === also && !f.audienceKey)),
  )
  if (longest) withHours.sort((a, b) => (b.detailFields?.length ?? 0) - (a.detailFields?.length ?? 0))
  for (const category of withHours) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    const resources = body.resources as { id: string; name: string }[]
    if (body.ok && resources.length > 0) {
      return { category, item: resources[0] }
    }
  }
  throw new Error('No listing category with an Hours field has any listings')
}

/** A listing-kind category with at least one listing that actually has map
 *  coordinates — for map-specific tests. Distinct from categoryWithListings:
 *  a category can have real listings and still never produce a pin (no
 *  address collected — some categories turn "Has address" off entirely — so
 *  there's nothing to geocode). ResourceMapView's `allPoints` silently drops
 *  any listing missing `geo`, which means its category never gets a filter
 *  chip either; a map test that picked one of those via categoryWithListings
 *  would wait forever for a chip that can never render (seen for real: an
 *  admin added a "Cemetery" category with `hasAddress: false` and CI started
 *  failing here, not from a bug — see git blame around where this was added). */
export async function categoryWithMapPoints(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category; count: number }> {
  const all = await categories(request, community)
  for (const category of all.filter((c) => c.kind === 'listing')) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    if (!body.ok) continue
    const withGeo = (body.resources as { geo?: unknown }[]).filter((r) => r.geo)
    if (withGeo.length > 0) return { category, count: withGeo.length }
  }
  throw new Error('No listing category has any map-plottable (geocoded) listings — cannot test the map')
}

/** How many live listings each listing category has, by the API. */
export async function listingCounts(request: APIRequestContext, community: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const category of (await categories(request, community)).filter((c) => c.kind === 'listing')) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    counts[category.id] = body.ok ? (body.resources as unknown[]).length : 0
  }
  return counts
}

/** The listing-kind category with the MOST listings — for tests that need a
 *  page long enough to actually scroll. `categoryWithListings` returns the
 *  first one with any at all, which is routinely a 4-entry category whose
 *  page is shorter than the viewport; a scroll test on that scrolls zero
 *  pixels and then passes or fails for reasons having nothing to do with
 *  what it meant to check. Derived from the running app, not hardcoded —
 *  which category is biggest changes as an admin edits content. */
export async function largestCategory(
  request: APIRequestContext,
  community: string,
): Promise<{ category: Category; count: number }> {
  const all = await categories(request, community)
  let best: { category: Category; count: number } | null = null
  for (const category of all.filter((c) => c.kind === 'listing')) {
    const body = await apiGet(request, `/api/resources?category=${category.id}&community=${community}`)
    const count = body.ok ? (body.resources as unknown[]).length : 0
    if (!best || count > best.count) best = { category, count }
  }
  if (!best || best.count === 0) throw new Error('No listing category has any listings')
  return best
}

/** Opens an open listing's editor: its Edit listing, which opens the
 *  editor itself everywhere (Oct 15; on a category page it used to open
 *  the "+ Add" box first). `scope`: where the listing's own Edit listing
 *  is, when more than one could be on the page. */
export async function openListingEditor(page: Page, scope: Page | Locator = page): Promise<void> {
  await scope.getByRole('button', { name: 'Edit listing' }).filter({ visible: true }).click()
  await page.getByRole('heading', { name: 'Edit listing' }).filter({ visible: true }).first().waitFor()
}

/** The category page's own Add control — GenericDirectory's floating
 *  button, the same one on every viewport now (it used to be mobile-only,
 *  with desktop instead carrying a DirectoryHeader toolbar button and a
 *  separate SiteHeader "Add a place" picker; both were removed once every
 *  category page grew this floating button on desktop too). Scoped to
 *  `main` on the theory that a future site-wide Add entry point might
 *  reuse this exact name outside it. Used wherever a test needs to open
 *  THIS category's own Add form specifically, not just any Add entry point
 *  on the page. */
export function categoryAddButton(page: Page): Locator {
  // "Add a listing" since d8ccd8b ("listing" everywhere, dropping
  // "place"). This still said "Add a place" for a while afterwards, so every
  // test that opens Add failed to find the button — and those failures were
  // written off as the standing local baseline (AGENTS.md), measured at
  // that same commit.
  // "Add" since Oct 5; "Add or update" since Nov 27 (U1c, D1b); "Tell
  // us" since Dec 6 (tracker 115, P1/D1): a pill on a phone, a solid
  // button in the site header on a computer, opening the box with this
  // page's own Add a place yourself under it (openAddAPlace).
  return addButton(page)
}

/** Tell us: the header's button, on a phone and a computer. Named by
 *  test id as well as by name: the home's Tell us card (board D5 A, Dec 6)
 *  has a button of the same name, which isn't the site's own. */
export function addButton(page: Page) {
  return page
    .getByRole('button', { name: 'Tell us', exact: true })
    .and(page.getByTestId('header-add'))
    .filter({ visible: true })
}

/** Tell us, then the box's Add a place yourself: on a category's page,
 *  that page's Add to … (S2); anywhere else, Add a place (S1). */
export async function openAddAPlace(page: Page): Promise<void> {
  await categoryAddButton(page).click()
  await page.getByRole('dialog', { name: 'Tell us' }).getByRole('button', { name: 'Add a place yourself' }).click()
}

/** The add form: Tell us, Add a place yourself, a name typed and Next
 *  (the Google search itself needs a real Maps key and bills per search).
 *  A page without addresses goes straight to its form. Lands on the
 *  category's form of questions, in the box. */
export async function openAddForm(page: Page): Promise<void> {
  await openAddAPlace(page)
  const add = page.getByRole('dialog', { name: /^Add to / })
  const search = add.getByPlaceholder('Search by name or address…')
  await expect(search.or(add.getByTestId('editor-list'))).toBeVisible()
  if (await search.isVisible()) {
    await search.fill('Kosher Corner')
    await add.getByRole('button', { name: 'Next', exact: true }).click()
  }
}

/** Waits for the page to be settled enough to assert on.
 *
 *  Deliberately not `networkidle`: the map, the zmanim strip and geolocation
 *  keep connections open, so it never settles on some screens and the test
 *  times out having proved nothing. Playwright discourages it for this reason.
 *  Waiting for the app's own chrome is both faster and a real signal.
 *
 *  The chrome alone isn't the page, though. Until React has it, the streamed
 *  parts sit beside their placeholders (a category page has two `<main>`s
 *  and two counts for a few hundred milliseconds), and a click on a button
 *  that isn't hydrated yet does nothing. The location box's "Not now" used to
 *  buy most specs that wait, as it appeared only once React had the page;
 *  it went on Nov 18 and five tests failed in CI on the next run. So this
 *  waits for the placeholders to go and for React to own the header, the
 *  main and every button outside the map (Google draws its own).
 *
 *  The header there, not shown: a phone's Map folds it away over the map
 *  (`invisible h-0`), and a wait for it to show never ended there. */
export async function ready(page: Page): Promise<void> {
  await page.waitForLoadState('domcontentloaded')
  await page.locator('header').first().waitFor({ state: 'attached' })
  await page.waitForFunction(() => {
    if (document.querySelector('template[id^="B:"], div[hidden][id^="S:"]')) return false
    const owned = (el: Element) => Object.keys(el).some((k) => k.startsWith('__reactFiber$'))
    const ours = [...document.querySelectorAll('header, main, button')].filter((el) => !el.closest('.gm-style'))
    return ours.some((el) => el.matches('header')) && ours.every(owned)
  })
}

/** The home's search box, to type in. On a phone, tapping it opens the
 *  search screen (boards S4–S7, Dec 14), whose own box is the one typed in;
 *  on a computer it is the hero's box. */
export async function homeSearchBox(page: Page): Promise<Locator> {
  const phone = page.getByTestId('phone-hero')
  if (!(await phone.isVisible())) return page.getByTestId('desktop-hero').getByRole('textbox', { name: 'Search resources' })
  await phone.getByRole('textbox', { name: 'Search resources' }).click()
  const screen = page.getByTestId('search-screen')
  await expect(screen).toBeVisible()
  return screen.getByRole('textbox', { name: 'Search resources' })
}

/** The map's search box to type in: a computer's own, or on a phone the
 *  search screen its box opens (board S8, map, Dec 14). */
export async function mapSearchBox(page: Page): Promise<Locator> {
  const box = page.getByPlaceholder(/Search name, address/).filter({ visible: true })
  await box.click()
  const screen = page.getByTestId('search-screen')
  if (!(await screen.isVisible().catch(() => false))) {
    // A phone's screen arrives a moment after the tap.
    await screen.waitFor({ state: 'visible', timeout: 1500 }).catch(() => {})
  }
  return (await screen.isVisible()) ? screen.getByRole('textbox', { name: 'Search resources' }) : box
}

/** What the home search shows once it has read what's typed: the lines
 *  under a computer's box, or the phone screen's rows, its lines, or that
 *  it found nothing. */
export function homeSearchShown(page: Page): Locator {
  // The body's own children: Right now's rows, before typing, are in a
  // section of their own.
  const typed = page.locator(['search-screen-rows', 'search-screen-minyanim', 'search-screen-minyanim-tomorrow', 'search-screen-minyanim-none', 'search-nothing'].map((id) => `[data-testid="search-screen-body"] > [data-testid="${id}"]`).join(', '))
  return page.getByTestId('search-lines').or(typed).filter({ visible: true }).first()
}

/** Waits for every animation on the page that ends to have ended. A
 *  screen arrives moving (fadeIn: rising 6px over 180ms), so a position
 *  read straight after `ready` can be mid-rise (Nov 20, the search read up
 *  to 6px low). Endless ones (a spinner) are left out: they never finish. */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  )
}

/** The server's HTML with `<script>` contents removed — i.e. the markup a
 *  browser would actually lay out, minus the data React ships alongside it.
 *
 *  This distinction is the whole point. A React Server Components response
 *  carries every listing name and category label a second time, serialized into
 *  `self.__next_f.push(...)` inside a script tag, whether or not any of it was
 *  rendered. So `expect(html).toContain('Rodeph Shalom Synagogue')` passes on a
 *  page that rendered an empty shell — which is exactly what these tests were
 *  doing, while claiming to prove the opposite.
 *
 *  Streamed content is deliberately kept: React flushes late Suspense content
 *  into `<div hidden>` blocks and moves it with a script, and that content was
 *  still rendered on the server, so it counts. Only the serialized payload goes. */
export function serverMarkup(html: string): string {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
}

/** Counts requests this document made to the app's own /api/*.
 *
 *  Uses the performance timeline rather than Playwright's network events
 *  because the timeline resets per document. Network events accumulate across
 *  navigations, which produced a false "still fetching" reading during the
 *  server-rendering work.
 *
 *  Scoped to same-origin: Sentry's ingest URL is
 *  `https://<org>.ingest.<region>.sentry.io/api/<project>/envelope/…` — a
 *  bare `/api/` substring match (this test's original form) false-positives
 *  on that once a real `NEXT_PUBLIC_SENTRY_DSN` is configured (Sentry is
 *  inert without one), since Sentry's own path happens to contain `/api/`
 *  too, on a completely different domain. */
export async function apiCallsForThisDocument(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((name) => name.startsWith(`${location.origin}/api/`))
      .map((name) => name.replace(location.origin, '')),
  )
}

/** Opens an admin page and waits until it has said who's signed in and
 *  loaded what it shows, so the test's own checks start on the page rather
 *  than on its loading line. */
export async function openAdmin(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.getByText(/^Signed in as /).first()).toBeAttached()
  await expect(page.getByText(/^Loading/)).toHaveCount(0)
}
