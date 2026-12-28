import { getAdminClient } from '@/lib/supabase/admin'
import { dayNumber, inTurn } from './inTurn'
import { fewAtATime } from './fewAtATime'
import { jobsOff } from './jobOff'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { approvedIn, listResourcesForAdmin, normalizeRow } from '@/lib/resourceStore'
import { addWatch, listWatches, removeWatch, updateWatch } from '@/lib/watchStore'
import { fetchPublic, troubleClause, type Trouble } from '@/lib/menuReader'
import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { listedAs, readListingPage, type PageSource } from '@/lib/listingPageRun'
import type { HoursPage } from '@/lib/hoursPages'
import { findPages } from '@/lib/pageFinder'
import { pageRenderer } from '@/lib/renderPage'
import { MIKVAH_LINK_WORDS, SHUL_LINK_WORDS } from '@/lib/schedulePages'
import type { Render } from '@/lib/menuReader'
import { HOURS_FOUND_CREATOR, HOURS_SEARCHED_CREATOR, PAGE_JOBS, foundPageLabel, homePageWatchChanges, hoursJobCategories, ownSiteCategories, hoursSearchedUrl, hoursWatchChanges, isHoursOff, isHoursSearched, jobWords, hoursPagesToRead, searchDue, searchReason, timesPagesToRead, type PageJob } from '@/lib/hoursJob'
import { isListingPageWatch, pageReadsFor } from '@/lib/listingPageWatch'
import { runAndRecord } from '@/lib/watchRunner'
import { siteCategories } from '@/lib/watchFindings'
import type { Watch } from '@/lib/watches'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource, ResourceRow } from '@/types'

// The hours job's database and network half (hoursJob.ts has the rules).
// Run every morning by /api/cron/watches before the reads, and by the job's
// page for a place it shows as can't be read. Fetches only: the AI reads a
// page when the daily run does. Server-only.

/** How it reaches the web, for tests. */
export type HoursReach = {
  fetchHome?: (url: string) => Promise<{ url: string; body: string } | { error: string }>
  readPage?: (url: string) => Promise<PageSource | null>
  /** Draws a page in a browser; null, never. Its own browser when left out. */
  render?: Render | null
}

/** A website's home page, after its redirects, or why it didn't open. */
export async function fetchHome(url: string): Promise<{ url: string; body: string } | { error: string }> {
  let trouble: Trouble | null = null
  const page = await fetchPublic(url, { headers: WATCH_FETCH_HEADERS, trouble: (t) => (trouble = t) })
  if (page?.type === 'html') return page
  return { error: trouble ? troubleClause(trouble) : 'it isn’t a web page' }
}

/** A place's pages that may give its weekly hours, or a shul's its
 *  davening times, from its website, as the one finder finds them
 *  (pageFinder.ts): its home page drawn in a browser when a plain request
 *  is turned away, its links ranked by what they say, and a step further
 *  on the best few. The best FINDER_READS are opened, each kept if it has
 *  a clock time of its own (hoursPagesToRead), a shul's if it has a davening time
 *  and isn't another copy of a calendar (timesPagesToRead). One that
 *  doesn't open is `unloaded`. Until Dec 21 the search read only the home
 *  page's links, never drawing a page, so it found nothing on a site that
 *  turned it away. */
export async function searchHoursPages(website: string, timezone: string, reach: HoursReach = {}, job: PageJob = 'hours'): Promise<{ found: HoursPage[]; unloaded: string[] } | { error: string }> {
  let homeError: string | null = null
  const plain = reach.fetchHome ?? fetchHome
  const fetchOne = async (url: string) => {
    const got = await plain(url)
    if ('error' in got) {
      homeError ??= got.error
      return null
    }
    return { url: got.url, html: got.body }
  }
  // One browser for the search and its reads, closed after (renderPage.ts).
  const own = reach.render === undefined ? pageRenderer() : null
  const render = reach.render === undefined ? own!.render : reach.render
  try {
    const finder = await findPages(website, render, job === 'times' ? SHUL_LINK_WORDS : MIKVAH_LINK_WORDS, fetchOne)
    if (!finder.home) return { error: homeError ?? 'it couldn’t be reached' }
    // A shul's calendar may be posted as pictures (calendarPictures.ts).
    const read = reach.readPage ?? ((u: string) => readListingPage(u, { timezone, pictures: job === 'times', render }))
    const pages = finder.candidates.slice(0, FINDER_READS).map((c) => ({ url: c.url, link: c.text === '(home page)' ? null : c.text || null }))
    const sources = await fewAtATime(pages, PAGES_AT_ONCE, (p) => read(p.url).catch(() => null))
    const keep = job === 'times' ? timesPagesToRead(sources) : hoursPagesToRead(sources)
    const again = sameWordsAsEarlier(sources.map((s, i) => (keep[i] ? (s?.text ?? null) : null)))
    return {
      found: pages.filter((_, i) => keep[i] && !again[i]),
      unloaded: pages.filter((_, i) => !sources[i]).map((p) => p.url),
    }
  } finally {
    await own?.close()
  }
}

/** Which of these pages' words are an earlier one's over again: one
 *  page at two addresses. Chabad of the Main Line's schedule is at
 *  ".../aid/1628794/jewish/Schedule.htm" and "article.asp?aid=1628794";
 *  both were watched, each proposed the same things, and each left the
 *  usual times to the other, so neither would have filed them (the
 *  Philly dry run, Dec 23). Only a page with enough words to be told
 *  apart by them; one with none (a picture, a PDF) is never another's. */
export function sameWordsAsEarlier(texts: readonly (string | null)[]): boolean[] {
  const seen = new Set<string>()
  return texts.map((t) => {
    const words = (t ?? '').replace(/\s+/g, ' ').trim()
    if (words.length < 200) return false
    if (seen.has(words)) return true
    seen.add(words)
    return false
  })
}

/** The finder's best pages opened, as the trials read them (Dec 18–21). */
export const FINDER_READS = 6

/** Long enough for a website drawn in a browser (Sons of Israel's took
 *  23s to find in the Dec 21 dry run), short enough to leave the morning's
 *  run its time for the reads (/api/cron/watches). */
export const SEARCH_DEADLINE_MS = 40_000

/** Websites searched at once, and pages of one website read at once: a
 *  site isn't sent all its links in one moment (fewAtATime.ts), and the
 *  one browser isn't drawing a dozen pages (3 since Dec 21, when it began
 *  drawing; few places are due on a night). */
const SITES_AT_ONCE = 3
const PAGES_AT_ONCE = 3

/** A job page's "Read them now" searches a place's website first, given
 *  at most this long. 10s until Dec 21, when its route had 60s (the host
 *  cut Sons of Israel's off, Oct 22); the route has 300s now, and a site
 *  drawn in a browser takes up to ~25s to search. */
export const CHECK_SEARCH_MS = 40_000

export const deadline = <T,>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work, new Promise<null>((done) => setTimeout(() => done(null), ms))])

/** The places with the job in one community, and their categories. */
export async function hoursJobPlaces(
  community: string,
  job: PageJob = 'hours',
  listings: Promise<readonly ResourceRow[]> = listResourcesForAdmin(community),
): Promise<{ categories: CategoryConfig[]; places: DirectoryResource[] }> {
  const [all, rows] = await Promise.all([listCategoriesUncached(community), listings])
  const categories = hoursJobCategories(all, job)
  return { categories, places: approvedIn(rows, categories).map(normalizeRow).sort((a, b) => a.name.localeCompare(b.name)) }
}

/** A community's places whose own websites are read for what Google
 *  doesn't have (ownSiteCategories), and their categories. */
async function ownSitePlaces(community: string, listings: Promise<readonly ResourceRow[]> = listResourcesForAdmin(community)): Promise<{ categories: CategoryConfig[]; places: DirectoryResource[] }> {
  const [all, rows] = await Promise.all([listCategoriesUncached(community), listings])
  const categories = ownSiteCategories(all)
  return { categories, places: approvedIn(rows, categories).map(normalizeRow) }
}

/** The places whose website findings wait under their kind's row on the
 *  Watches tab (siteCategories): ownSitePlaces less the food places, whose
 *  wait on Main dishes. */
export async function sitePlaces(
  community: string,
  listings: Promise<readonly ResourceRow[]> = listResourcesForAdmin(community),
): Promise<{ categories: CategoryConfig[]; places: DirectoryResource[] }> {
  const own = await ownSitePlaces(community, listings)
  const categories = siteCategories(own.categories)
  const ids = new Set(categories.map((c) => c.id))
  return { categories, places: own.places.filter((p) => ids.has(p.category)) }
}

export const websiteOf = (p: DirectoryResource): string | null => (typeof p.website === 'string' && p.website.trim() ? p.website.trim() : null)

/** Keeps a place's search (HOURS_SEARCHED_CREATOR): when, the website
 *  searched, and why it left the place with no page (`reason`, null when
 *  it has one), for its job's page to show without searching again and
 *  for the morning run to tell when it's due again (searchDue). Returns
 *  what's kept. */
export async function recordSearch(
  slug: string,
  place: { id: string; name: string },
  job: PageJob,
  reason: string | null,
  watches: readonly Watch[],
  website: string | null,
  at = new Date().toISOString(),
): Promise<Watch | null> {
  const url = hoursSearchedUrl(place.id, job)
  const kept = watches.find((w) => isHoursSearched(w) && w.url === url) ?? null
  const w = kept ?? (await addWatch(slug, { kind: 'website', url, resourceId: place.id, label: `${place.name}: ${jobWords(job).what} searched`, createdBy: HOURS_SEARCHED_CREATOR, active: false }))
  if (!w) return null
  await updateWatch(slug, w.id, { lastRunAt: at, lastError: reason, pageHash: website })
  return { ...w, lastRunAt: at, lastError: reason, pageHash: website }
}

/** Watches every place's hours pages, and every shul's pages with its
 *  times, found from its website, and takes away the search's own pages
 *  it no longer finds (hoursWatchChanges). All places of both jobs at
 *  once, each given SEARCH_DEADLINE_MS; one that takes longer, or whose
 *  website doesn't open, is left as it is. A place left with no page
 *  keeps why (recordSearch). Returns what it did, for the run's log.
 *
 *  `stopBy`: no place's search starts after it (Nov 18 review: every
 *  place, every night, could take the watches' own time in the morning
 *  run). One not reached is left as it is, as one that took too long is,
 *  and the places are taken in turn (inTurn), so it isn't the same ones
 *  left out each night. `only`: that community's places alone. */
export async function syncHoursWatches(reach: HoursReach = {}, ms = SEARCH_DEADLINE_MS, stopBy = Infinity, only?: string): Promise<{ community: string; added: number; removed: number }[]> {
  const { data, error } = await getAdminClient().from('community').select('slug, timezone')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  const out = []
  // The communities in turn as well as their places: one minute covers them
  // all, and the first in a fixed order could spend it, leaving the next
  // community's places never searched (Nov 20).
  // One browser for the night's searches (renderPage.ts), closed after.
  const own = reach.render === undefined ? pageRenderer() : null
  const render = reach.render === undefined ? own!.render : reach.render
  try {
    const communities = [...((data ?? []) as { slug: string; timezone: string }[])].filter((c) => !only || c.slug === only).sort((a, b) => a.slug.localeCompare(b.slug))
    for (const { slug, timezone } of inTurn(communities, dayNumber())) {
      const { watches, available } = await listWatches(slug)
      if (!available) continue
      // A job the community turned off isn't searched for (jobOff.ts): off
      // means nothing is read, the search for its pages included.
      const off = jobsOff(watches)
      const jobs = await Promise.all(PAGE_JOBS.filter((job) => !off.includes(job)).map(async (job) => (await hoursJobPlaces(slug, job)).places.map((place) => ({ place, job }))))
      const places = inTurn(jobs.flat(), dayNumber())
      const own = await ownSitePlaces(slug)
      if (!places.length && !own.places.length) continue
      // Only a place with a reason is searched (searchDue); the rest keep
      // their pages, read as every night.
      const due = places.filter(({ place, job }) => !watches.some((w) => w.resourceId === place.id && isHoursOff(w)) && searchDue({ id: place.id, website: websiteOf(place) }, job, watches) !== null)
      const searches = await fewAtATime(due, SITES_AT_ONCE, async ({ place: p, job }) => {
        if (Date.now() > stopBy) return null
        const website = websiteOf(p)
        return { website, got: website ? await deadline(searchHoursPages(website, timezone, { render, ...reach }, job).catch(() => null), ms) : null }
      })
      let added = 0
      let removed = 0
      for (const [i, { place, job }] of due.entries()) {
        const searched = searches[i]
        if (!searched) continue
        const { website, got } = searched
        const { add, remove } = hoursWatchChanges(place, got && !('error' in got) ? got : null, watches)
        let pages = watches.filter((w) => w.resourceId === place.id && isListingPageWatch(w) && !remove.includes(w.id)).length
        for (const w of add) {
          if (await addWatch(slug, { kind: 'website', url: w.url, resourceId: place.id, label: w.label, createdBy: HOURS_FOUND_CREATOR })) {
            added++
            pages++
          }
        }
        for (const id of remove) {
          await removeWatch(slug, id)
          removed++
        }
        await recordSearch(slug, place, job, searchReason(website, got, pages, job), watches, website)
      }
      // A place's website, for its hours, phone and email when Google doesn't
      // keep them (homePageWatchChanges). No search: its home page is it.
      for (const place of own.places) {
        const category = own.categories.find((c) => c.id === place.category)
        if (!category) continue
        const { add, remove, adopt = [] } = homePageWatchChanges({ id: place.id, name: place.name, website: websiteOf(place), details: place as unknown as Record<string, unknown> }, category, watches)
        for (const w of add) {
          if (await addWatch(slug, { kind: 'website', url: w.url, resourceId: place.id, label: w.label, createdBy: HOURS_FOUND_CREATOR })) added++
        }
        for (const id of adopt) {
          await adoptMenuWatch(slug, id, place.name)
          added++
        }
        for (const id of remove) {
          await removeWatch(slug, id)
          removed++
        }
      }
      out.push({ community: slug, added, removed })
    }
    return out
  } finally {
    await own?.close()
  }
}

/** What makes a page's reading at Add its baseline: the job it was read
 *  for, and the listing's own times or hours as approved (listedAs). Null for a kind of place whose pages aren't read. */
export type PageBaseline = { job: PageJob; listedAs: string; at: string }
export function pageBaseline(row: ResourceRow, category: CategoryConfig, now = Date.now()): PageBaseline | null {
  const reads = pageReadsFor(category)
  return reads ? { job: reads.kind, listedAs: listedAs(normalizeRow(row), reads), at: new Date(now).toISOString() } : null
}

/** The pages a place's times or hours were read from when it was added
 *  (placeDraft.ts, `pages`), made its sources as it is approved: each a
 *  page found, read from tonight on, and its search recorded as having
 *  found them, so the morning run doesn't look again until that stands no
 *  longer (searchDue).
 *
 *  Until Dec 27 adding found a shul's page, read it and kept only the
 *  times; the morning run then looked for the page afresh, by the same
 *  search under its own clock. On a city nobody had tuned for, two shuls of
 *  three were left with nothing reading their times: each site "took too
 *  long to read", an hour after Add had read it. Returns how many were kept. */
export async function keepPagesRead(
  community: string,
  place: { id: string; name: string },
  website: string | null,
  pages: readonly { url: string; job: PageJob; hash?: string; readings?: Record<string, unknown> }[],
  baseline?: PageBaseline | null,
): Promise<number> {
  if (!pages.length) return 0
  const { watches, available } = await listWatches(community)
  if (!available) return 0
  let kept = 0
  for (const page of pages) {
    if (watches.some((w) => w.resourceId === place.id && w.url === page.url)) continue
    const w = await addWatch(community, { kind: 'website', url: page.url, resourceId: place.id, label: foundPageLabel(place.name, null), createdBy: HOURS_FOUND_CREATOR })
    if (!w) continue
    kept++
    // The reading that filled the draft is this page's baseline: its
    // fingerprint, and the listing it was read into. Its first night finds
    // an unchanged page and a listing as it was compared, and leaves it
    // (Dec 27: three of four new places got a card the night they were
    // added, two for the second reading of an unchanged page differing
    // from the first). A shul's page is read again when a new week comes
    // into view, or its words change (pageFingerprint); and what the
    // reader made of it then is its first kept reading, so the same words
    // read again give the same usual times.
    if (page.hash && baseline && baseline.job === page.job) {
      await updateWatch(community, w.id, {
        pageHash: page.hash,
        lastCheck: { at: baseline.at, what: page.job, from: null, result: 'agrees', read: [], differences: [], queue: null, listedAs: baseline.listedAs, ...(page.readings ? { readings: page.readings } : {}) },
      })
    }
  }
  for (const job of new Set(pages.map((p) => p.job))) await recordSearch(community, place, job, null, watches, website)
  return kept
}

/** Its menu watch, on its website, made its home page watch: read on its
 *  first morning as a page found is (no fingerprint yet), its menu too. */
async function adoptMenuWatch(community: string, id: string, name: string) {
  await updateWatch(community, id, { createdBy: HOURS_FOUND_CREATOR, label: foundPageLabel(name, null), pageHash: null })
}

/** One place's website, watched and read now rather than at the morning's
 *  run, when the admin has just said it's Not on Google (the user, Oct 25:
 *  "CKids Philly doesn't check website once I said it's not on google").
 *  Its page is read in full, as Read it now does, so what it says is in
 *  before the admin is made the checker of anything. Nothing for a kind
 *  of place whose website isn't read, or a place with none. Returns
 *  whether a page was read. */
export async function readOwnSiteNow(community: string, placeId: string): Promise<boolean> {
  const own = await ownSitePlaces(community)
  const place = own.places.find((p) => p.id === placeId)
  const category = place && own.categories.find((c) => c.id === place.category)
  if (!place || !category) return false
  const { watches, available } = await listWatches(community)
  if (!available) return false
  const { add, adopt = [] } = homePageWatchChanges({ id: place.id, name: place.name, website: websiteOf(place), details: place as unknown as Record<string, unknown> }, category, watches)
  const added = (await Promise.all(add.map((w) => addWatch(community, { kind: 'website', url: w.url, resourceId: place.id, label: w.label, createdBy: HOURS_FOUND_CREATOR })))).filter((w): w is Watch => !!w)
  for (const id of adopt) {
    await adoptMenuWatch(community, id, place.name)
    const w = watches.find((x) => x.id === id)
    if (w) added.push({ ...w, createdBy: HOURS_FOUND_CREATOR, label: foundPageLabel(place.name, null), pageHash: null })
  }
  for (const w of added) await runAndRecord(w, undefined, undefined, { full: true })
  return added.length > 0
}
