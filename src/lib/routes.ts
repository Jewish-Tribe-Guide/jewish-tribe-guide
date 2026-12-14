// ─────────────────────────────────────────────────────────────────────────────
// The site's URL shape.
//
//   /                        → redirects to the default community
//   /philly                  → home
//   /philly/all              → the full category index
//   /philly/map              → the map
//   /philly/feedback         → the feedback form
//   /philly/grocery          → a category directory, or a form wizard
//   /philly/grocery/abc123   → one listing
//
// Community lives in the path rather than localStorage or a query param so a
// link always names the community it shows. A link sent in a WhatsApp group
// has to open the same directory for everyone who taps it, whatever community
// their own device last looked at.
//
// Category and form slugs sit directly under the community with no `/c/`
// namespace segment. They already share one namespace in the UI (a mobile tab
// target resolves as a category first, then as a form), the set is small and
// admin-curated rather than open user content, and `/philly/grocery` is a
// better link to read and to index than `/philly/c/grocery`. The cost is that a
// slug could collide with one of the fixed screens below, which RESERVED_SLUGS
// prevents at the point a category or form is created.
// ─────────────────────────────────────────────────────────────────────────────

import { statusPages, type CategoryConfig, type CategoryKind } from './categories'
import { stepCount } from './stepAddress'

/** The fixed, hand-built screens (see FindResources) a card opens rather
 *  than a list of places: Zmanim & Shabbos. Their URL slug is one of these
 *  literals, permanently, regardless of what an admin names the matching
 *  category, which only supplies display text (its pluralLabel and
 *  description), the way a card's label can be edited without moving what
 *  it links to.
 *
 *  A category's slug is derived from its label (see createCategory), so
 *  "Zmanim & Shabbos" got a slug of its own; this map is what makes
 *  `/zmanim` resolve to the zmanim-kind category whatever its slug is. */
export const FIXED_VIEW_KINDS: Record<string, CategoryKind> = {
  zmanim: 'zmanim',
}

/** Old short addresses, kept so what people saved still opens: `/eruv` was
 *  the Eruv screen's own address, and is what shared links and saved
 *  searches from before Nov 30 say. It leads to the first page whose places
 *  answer with a Status (tracker 110), found by the field, never by a kind or
 *  a name, as at that page's own address. */
export const SHORT_ADDRESSES: Record<string, <C extends Pick<CategoryConfig, 'kind' | 'detailFields' | 'active'>>(categories: readonly C[]) => C | undefined> = {
  eruv: (categories) => statusPages(categories)[0],
}

/** A fixed view's own slug (`zmanim`), for linking to it: never the id of the
 *  category that gates it. Null for any other kind: link to the page's id. */
export const fixedViewSlug = (kind: CategoryKind): string | null => Object.keys(FIXED_VIEW_KINDS).find((slug) => FIXED_VIEW_KINDS[slug] === kind) ?? null

/** Slugs a category or form may never take, because a route already owns them.
 *  Enforced when an admin creates or renames one — see assertUsableSlug. */
export const RESERVED_SLUGS = new Set([
  // Screens under /[community]. `all`: All places (allPlaces.ts).
  'all',
  'map',
  'feedback',
  // The visitor's saved places and searches (the You tab), and its old
  // address, which goes there now.
  'you',
  'pinned',
  // Every category, grouped (the Browse tab).
  'browse',
  // What changed in the guide (step 7a).
  'changes',
  // The fixed views and short addresses above: a listing category named
  // "Eruv" would otherwise shadow the Eruv page at the same URL.
  ...Object.keys(FIXED_VIEW_KINDS),
  ...Object.keys(SHORT_ADDRESSES),
  // The old Jewish Medical Resources screen lived here. Its content was
  // made-up placeholder details, so the screen is gone, but the URL stays
  // reserved for the real hospital pages rather than going to a category.
  'hospitals',
  // Top-level routes that would otherwise look like a community.
  'admin',
  'inbox',
  'api',
  // The service worker's offline fallback, and the worker itself.
  'offline',
  'sw.js',
  // The site's About and Privacy pages — community-scoped routes
  // (/[community]/about, /[community]/privacy) even though their content
  // is one shared row across every community. A category named either
  // would otherwise shadow the real screen at that same URL.
  'about',
  'privacy',
  // A shared search answer: /[community]/ask/[question] (see shareAnswer.ts).
  'ask',
  // Generated app icons.
  'icons',
  // Framework and metadata paths.
  '_next',
  'favicon.ico',
  'manifest.webmanifest',
  'sitemap.xml',
  'robots.txt',
  'opengraph-image',
])

/** Turns a human label into a URL-safe slug, e.g. "Car Repair" → "car-repair".
 *  Lives here (not categoryStore, a server-only module) so the category
 *  editor can preview/derive a slug client-side as an admin types, not just
 *  once a save request round-trips to the server. */
export function slugify(label: string): string {
  return label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Why a slug can't be used, or null when it's fine. Checked by the admin
 *  category/form editors before saving, so a reserved slug is rejected at the
 *  point of creation rather than silently shadowing a real screen. */
export function slugRejectionReason(slug: string): string | null {
  const s = slug.trim().toLowerCase()
  if (!s) return 'A URL slug is required.'
  if (RESERVED_SLUGS.has(s)) {
    return `"${s}" is reserved for a built-in page. Please choose another name.`
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(s)) {
    return 'A URL slug may only contain lowercase letters, numbers and hyphens.'
  }
  return null
}

/** Throws if a slug can't be used as a URL segment. For server-side callers
 *  (the category/form write paths) that need to fail loudly. */
export function assertUsableSlug(slug: string): void {
  const reason = slugRejectionReason(slug)
  if (reason) throw new Error(reason)
}

// ── A shared question's URL segment ─────────────────────────────────────────
// See shareAnswer.ts. Here rather than there so building a link doesn't pull
// the whole search in.

/** Longest question a link carries. A question longer than this isn't one
 *  anybody shares. */
const MAX_QUESTION_LENGTH = 100

/** The question as a URL segment: lower case, words joined by hyphens,
 *  trailing punctuation dropped. "Where can I get challah?" →
 *  "where-can-i-get-challah". Search reads the hyphens as spaces. Lower
 *  case so one question is one page: "…get-Challah" and "…get-challah"
 *  were two, and on a filesystem that ignores case, one built page was
 *  served for both. */
export function questionSlug(question: string): string {
  return question
    .trim()
    .toLowerCase()
    .replace(/[?!.,\s]+$/, '')
    .replace(/\s+/g, '-')
    .slice(0, MAX_QUESTION_LENGTH)
}

/** The question back from its segment, or null when there isn't one. */
export function questionFromSlug(segment: string): string | null {
  let text: string
  try {
    text = decodeURIComponent(segment)
  } catch {
    return null
  }
  const question = text.replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
  return question && question.length <= MAX_QUESTION_LENGTH ? question : null
}

// ── URL builders ─────────────────────────────────────────────────────────────
// Every link in the app goes through these rather than composing paths inline,
// so the URL shape stays changeable from one file.

export const routes = {
  home: (community: string) => `/${community}`,
  map: (community: string) => `/${community}/map`,
  feedback: (community: string) => `/${community}/feedback`,
  /** You: the visitor's saved places and searches (see YouScreen). */
  you: (community: string) => `/${community}/you`,
  /** Every place, A to Z: what the home's "places" number opens (allPlaces.ts). */
  allPlaces: (community: string) => `/${community}/all`,
  /** Every category in the admin's groups: the Browse tab (see BrowseList). */
  browse: (community: string) => `/${community}/browse`,
  /** Places added, edited or taken out, by day (see whatChanged.ts). */
  changes: (community: string) => `/${community}/changes`,
  /** What one night validated (validatedNights.ts); `night` is its date. */
  validatedNight: (community: string, night: string) => `/${community}/changes/validated/${night}`,
  /** The events added on one day (whatChanged.ts, newEventDays); `day` is
   *  its date in the community's time. */
  newEvents: (community: string, day: string) => `/${community}/changes/events/${day}`,
  /** Community-agnostic content (one shared `page` row — see pagesStore.ts),
   *  but community-scoped chrome: living under `/[community]` is what gives
   *  these two the visiting community's own header/footer, rather than
   *  none at all (their old top-level location, outside every layout that
   *  supplies one). */
  about: (community: string) => `/${community}/about`,
  privacy: (community: string) => `/${community}/privacy`,
  /** A category directory or a form wizard — they share this namespace. */
  slug: (community: string, slug: string) => `/${community}/${slug}`,
  /** The third argument is normally a listing's friendly slug (see
   *  listingSlug.ts) — /philly/grocery/goldi-a1b2c3 — but any string works;
   *  resolveListing falls back to a bare id, so an older raw-id link keeps
   *  resolving. */
  listing: (community: string, slug: string, listingIdOrSlug: string) =>
    `/${community}/${slug}/${listingIdOrSlug}`,
  /** A search question's own page, the link "Share" copies:
   *  /philly/ask/challah-near-rittenhouse. See shareAnswer.ts. */
  ask: (community: string, question: string) => `/${community}/ask/${encodeURIComponent(questionSlug(question))}`,
}

/** Serializes the map's live view into query params, so a shared map link
 *  reopens the same pins and filters. Omits anything at its default rather than
 *  writing an empty value, keeping the common URL short. */
/** How many entries back the map was opened from: one, plus one for a
 *  place's sheet (MobileNearbySheet, in the entry's state) and one for each
 *  of its editor's steps (MapPlaceDetail, in the address: the edit, and
 *  Request removal on top), each pushed on top of the one before. */
export function mapBackSteps(state: unknown, search: string): number {
  const s = (state ?? {}) as { mapSheetOpen?: boolean }
  return 1 + (s.mapSheetOpen ? 1 : 0) + stepCount(search, ['editing'])
}

export function mapQueryString(state: {
  categories?: string[] | null
  query?: string | null
  openNow?: boolean
  /** Open now in these categories only (see mapFilters.ts). */
  openIn?: string[] | null
  bool?: string[] | null
  select?: Record<string, string[]> | null
  /** The point id of the pin currently shown in the detail panel/sheet, so
   *  the map reopens with the same place selected, not just the same pins
   *  and filters. */
  place?: string | null
  /** The Pinned chip is on (the visitor's pinned places; see pinned.ts). */
  pinned?: boolean
  /** Eruv lines on, over whatever places show; 'only' — the lines alone,
   *  no places (the Eruv chip from everything, or the Eruv page's Full
   *  map), which no `cat` can say since no `cat` means every category. */
  eruvim?: boolean | 'only'
  /** The category the visitor came from (its list's Map button, or a
   *  listing's map), so the phone's search bar shows a ‹ back to it (board
   *  G1, Nov 16). Says nothing about which places show. */
  from?: string | null
}): string {
  const params = new URLSearchParams()
  if (state.categories?.length) params.set('cat', state.categories.join(','))
  if (state.pinned) params.set('pinned', '1')
  if (state.eruvim) params.set('eruv', state.eruvim === 'only' ? 'only' : '1')
  if (state.query) params.set('q', state.query)
  if (state.openNow) params.set('open', '1')
  else if (state.openIn?.length) params.set('open', state.openIn.join(','))
  if (state.bool?.length) params.set('is', state.bool.join(','))
  if (state.place) params.set('place', state.place)
  if (state.select && Object.keys(state.select).length) {
    // key:v1|v2 pairs, comma separated — readable and safe in a URL.
    params.set(
      'sel',
      Object.entries(state.select)
        .map(([k, vs]) => `${k}:${vs.join('|')}`)
        .join(','),
    )
  }
  if (state.from) params.set('from', state.from)
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

/** Reads back what mapQueryString wrote. Tolerant of junk — a malformed param
 *  yields the default rather than throwing, since these arrive from user-edited
 *  URLs and old links. */
export function parseMapQuery(params: URLSearchParams): {
  categories: string[] | null
  query: string | null
  openNow: boolean
  openIn: string[] | null
  bool: string[] | null
  select: Record<string, string[]> | null
  place: string | null
  pinned: boolean
  eruvim: boolean | 'only'
  from: string | null
} {
  const list = (v: string | null) => {
    const items = (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    return items.length ? items : null
  }

  const rawSelect = params.get('sel')
  let select: Record<string, string[]> | null = null
  if (rawSelect) {
    const entries = rawSelect
      .split(',')
      .map((pair) => pair.split(':'))
      .filter((parts): parts is [string, string] => parts.length === 2 && !!parts[0] && !!parts[1])
      .map(([k, vs]) => [k, vs.split('|').filter(Boolean)] as const)
      .filter(([, vs]) => vs.length > 0)
    if (entries.length) select = Object.fromEntries(entries)
  }

  return {
    categories: list(params.get('cat')),
    query: params.get('q') || null,
    openNow: params.get('open') === '1',
    openIn: params.get('open') === '1' ? null : list(params.get('open')),
    bool: list(params.get('is')),
    select,
    place: params.get('place') || null,
    pinned: params.get('pinned') === '1',
    // Any value: links from when eruvim could be picked one by one
    // (?eruv=center-city) turn them all on.
    eruvim: params.get('eruv') === 'only' ? 'only' : params.has('eruv'),
    from: params.get('from') || null,
  }
}
