// One run of an events source (eventsWatch.ts has the rules): read its
// calendar or events page, and file what's new, what moved and what left it
// to To do. Changes no listing: a person approves every event. Server-only.
//
// Run nightly by /api/cron/watches with the other watches, on demand by the
// Events job page's Read now, and read once without filing by its Add a
// source (previewEventsSource).

import { getAdminClient } from '@/lib/supabase/admin'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { readCommunity } from '@/lib/communityStore'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { readAll } from '@/lib/readAll'
import { replacePendingSuggestion, submitListingCreate, submitListingDelete, submitListingUpdate } from '@/lib/submissionStore'
import { contactKeysOf } from '@/lib/eruvFieldTypes'
import { fetchPublic, htmlToText, type Render } from '@/lib/menuReader'
import { pageRenderer } from '@/lib/renderPage'
import { drawnInTurn } from '@/lib/nightDraw'
import type { MenuReadBudget } from '@/lib/menuWatchRun'
import { hasWrittenDate, pageTextEntries, pageTextHash, readEventsPage } from '@/lib/eventsPageReader'
import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import { searchEventsPages, type EventsPageFound, type EventsPageRead } from '@/lib/eventsFind'
import { MAX_FEED_BYTES, calendarFeeds, icsEntries, isIcs, type CalendarEntry } from '@/lib/calendarFeed'
import { addDays, dayInTimezone } from '@/lib/isoDay'
import { eventLinkFieldOf, hostFieldsOf, readHost, readWhen, whenFieldOf, type When } from '@/lib/whenField'
import { listCheck, type WatchOutcome } from '@/lib/watches'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource, ResourceSubmission } from '@/types'
import type { EventsContext } from '@/lib/messageEvents'
import {
  EVENTS_AHEAD_DAYS,
  eventsToKeep,
  hostOf,
  pageEvents,
  pageTitle,
  planEvents,
  ownLink,
  readEventFiled,
  type EarlierEvent,
  type EventFiled,
  type EventsKind,
  type PendingEvent,
  waitingFromOthers,
  type AlsoWaiting,
  titleKey,
} from '@/lib/eventsWatch'

/** Days back a calendar is read, so a weekly thing is told by its last
 *  week too. */
const READ_BACK_DAYS = 14

export type SourceRead =
  | {
      ok: true
      title: string
      kind: EventsKind | null
      entries: CalendarEntry[]
      /** A page with no feed and no event data: its words, for the AI
       *  (eventsPageReader.ts), when they give a date at all. */
      text?: string
    }
  | { ok: false; error: string }

/** A source's page and its events, read by code. A page that turns the
 *  reader away, or has no feed and no event data, is drawn in a browser
 *  when `render` is given. */
export async function readEventsSource(
  url: string,
  { timezone, today, fetchImpl, render }: { timezone: string; today: string; fetchImpl?: typeof fetch; render?: Render | null },
): Promise<SourceRead> {
  const fetched = await fetchPublic(url, { fetchImpl, headers: WATCH_FETCH_HEADERS, maxBytes: MAX_FEED_BYTES })
  const drawn = !fetched && render ? await render(url) : null
  const page = fetched ?? (drawn && { url: drawn.url, type: 'html' as const, body: drawn.body })
  if (!page) return { ok: false, error: 'Couldn’t open this page' }
  if (page.type !== 'html') return { ok: false, error: 'This is a file, not a page of events' }
  const [from, to] = [addDays(today, -READ_BACK_DAYS), addDays(today, EVENTS_AHEAD_DAYS)]
  // The address may be the feed itself.
  if (isIcs(page.body)) {
    const name = /^X-WR-CALNAME:(.+)$/m.exec(page.body)?.[1]?.trim()
    return { ok: true, title: name || pageTitle('', page.url), kind: 'calendar', entries: icsEntries(page.body, timezone, from, to) }
  }
  const title = pageTitle(page.body, page.url)
  // A feed the page links to or embeds, ahead of what's in its scripts.
  for (const feed of calendarFeeds(page.body, page.url).slice(0, 2)) {
    const got = await fetchPublic(feed, { fetchImpl, headers: WATCH_FETCH_HEADERS, maxBytes: MAX_FEED_BYTES })
    if (got?.type === 'html' && isIcs(got.body)) return { ok: true, title, kind: 'calendar', entries: icsEntries(got.body, timezone, from, to) }
  }
  const own = pageEvents(page.body, timezone)
  if (own) return { ok: true, title, kind: own.kind, entries: own.entries }
  // Its events may load after the page does (the Weitzman's, Mikveh
  // Israel's): drawn in a browser, and read as drawn when it can be.
  let text = htmlToText(page.body)
  const again = !drawn && render ? await render(url) : null
  if (again) {
    const own = pageEvents(again.body, timezone)
    if (own) return { ok: true, title, kind: own.kind, entries: own.entries }
    const drawnText = htmlToText(again.body)
    if (hasWrittenDate(drawnText)) text = drawnText
  }
  return { ok: true, title, kind: null, entries: [], ...(hasWrittenDate(text) ? { text } : {}) }
}

/** `find`: when the page lists no events, the site is searched for the
 *  page that does, and `url` is that page's.
 *  Add a source's look at a page before it's added (V2e, V2f): its name,
 *  what kind of page it is, and how many events it would send to To do.
 *  A page of words is read by the AI once here, as Check now reads it. */
export async function previewEventsSource(
  community: string,
  url: string,
  fetchImpl?: typeof fetch,
  now = Date.now(),
  { apiKey = process.env.OPENAI_API_KEY, renderer, find = false }: { apiKey?: string; renderer?: ReturnType<typeof pageRenderer> | null; find?: boolean } = {},
) {
  const { timezone } = await readCommunity(community)
  const today = dayInTimezone(timezone, now)
  const drawer = renderer === undefined ? pageRenderer() : renderer
  let read: SourceRead
  try {
    read = await readEventsSource(url, { timezone, today, fetchImpl, render: drawer?.render ?? null })
    if (!read.ok) return read
    const entries = read.text && apiKey ? pageTextEntries(await readEventsPage(read.text, { title: read.title, apiKey, fetchImpl }), today) : read.entries
    const found = eventsToKeep(entries, today).length
    const kind = read.text && apiKey ? ('events page' as const) : read.kind
    if (found || !find) return { ok: true as const, title: read.title, kind, found, url }
    // The address given lists none: the site's own page of events, found
    // as a shul's schedule is (Dec 25). Until then a site's home page or
    // a calendar of davening times was kept as a source that gave nothing.
    const [best] = await findEventsPages(url, { timezone, today, apiKey, render: drawer?.render ?? null, fetchImpl }).catch(() => [])
    return best ? { ok: true as const, title: best.title, kind: best.kind, found: best.found, url: best.url } : { ok: true as const, title: read.title, kind, found, url }
  } finally {
    await drawer?.close()
  }
}

/** A page read for the finder (eventsFind.ts): its events to come, each
 *  as its title and day. A page of words is read by the AI. */
export async function eventsOnPage(
  url: string,
  { timezone, today, apiKey, render, fetchImpl }: { timezone: string; today: string; apiKey?: string; render: Render | null; fetchImpl?: typeof fetch },
): Promise<EventsPageRead> {
  const read = await readEventsSource(url, { timezone, today, fetchImpl, render })
  if (!read.ok) return null
  const entries = read.text && apiKey ? pageTextEntries(await readEventsPage(read.text, { title: read.title, apiKey, fetchImpl }), today) : read.entries
  return { title: read.title, kind: read.text ? 'events page' : read.kind, events: eventsToKeep(entries, today).map((e) => `${titleKey(e.title)}|${e.date}`) }
}

/** A site's pages of events, found from any address on it (eventsFind.ts):
 *  the address given and its links, the fullest page first. */
export async function findEventsPages(
  website: string,
  { timezone, today, apiKey = process.env.OPENAI_API_KEY, render, fetchImpl }: { timezone: string; today: string; apiKey?: string; render: Render | null; fetchImpl?: typeof fetch },
): Promise<EventsPageFound[]> {
  return searchEventsPages(website, { render, read: (url) => eventsOnPage(url, { timezone, today, apiKey, render, fetchImpl }) })
}

/** The page events go on: the first one on the site with a When field. The
 *  watch runs only while there is one (the user, Dec 6). */
export const eventsPageOf = (categories: readonly CategoryConfig[]) => categories.find((c) => c.active !== false && whenFieldOf(c)) ?? null

/** The new events waiting in To do on the events page, from anyone, each
 *  with the source that filed it (EventFiled.source), null for a person's. */
export async function newEventsWaiting(
  community: string,
  pageId: string,
  whenKey: string,
  hostKey: string | null = null,
): Promise<{ ok: true; events: (PendingEvent & { source: string | null })[] } | { ok: false; error: string }> {
  const read = await readAll((from, to) => getAdminClient()
    .from('submission')
    .select('payload')
    .eq('community_id', community)
    .eq('status', 'pending')
    .eq('operation', 'create')
    .eq('target_type', 'listing')
    .eq('payload->>category', pageId)
    .order('id')
    .range(from, to))
  if (read.error) return { ok: false, error: `Couldn’t read the queue: ${read.error.message}` }
  return {
    ok: true,
    events: (read.data as { payload: Record<string, unknown> }[]).map((r) => ({
      name: String(r.payload?.name ?? ''),
      when: readWhen((r.payload?.details as Record<string, unknown> | undefined)?.[whenKey]),
      hostId: hostKey ? (readHost((r.payload?.details as Record<string, unknown> | undefined)?.[hostKey])?.id ?? null) : null,
      source: readEventFiled(r.payload?.event)?.source ?? null,
    })),
  }
}

/** What filing an event read from a post or a newsletter needs
 *  (messageEvents.ts): the events page, what's on it and what's waiting,
 *  and the day it was sent. Null when the guide has no events page. */
export async function eventsContextFor(
  community: { slug: string; timezone: string },
  categories: readonly CategoryConfig[],
  listings: readonly DirectoryResource[],
  { sentAt, hostId, source, now = Date.now() }: { sentAt: string | number | null | undefined; hostId: string | null; source: string; now?: number },
): Promise<EventsContext | null> {
  const page = eventsPageOf(categories)
  const whenKey = page && whenFieldOf(page)
  if (!page || !whenKey) return null
  const hostKey = hostFieldsOf(page)[0] ?? null
  const waiting = await newEventsWaiting(community.slug, page.id, whenKey, hostKey)
  if (!waiting.ok) throw new Error(waiting.error)
  const today = dayInTimezone(community.timezone, now)
  const sent = sentAt === null || sentAt === undefined ? NaN : typeof sentAt === 'number' ? sentAt : Date.parse(sentAt)
  return {
    page,
    byId: new Map(listings.map((l) => [l.id, l])),
    sentOn: Number.isFinite(sent) ? dayInTimezone(community.timezone, sent) : today,
    today,
    onPage: listings.filter((l) => l.category === page.id).map((l) => ({ id: l.id, name: l.name, when: readWhen(l[whenKey]), hostId: hostKey ? (readHost(l[hostKey])?.id ?? null) : null })),
    pending: waiting.events,
    hostId,
    source,
  }
}

/** How a suggestion says where it came from: "BZBI's calendar". */
export const sourceFrom = (label: string, kind: EventsKind | null) => `${label}’s ${kind === 'events page' ? 'events page' : 'calendar'}`

export async function runEventsSource(
  community: string,
  { url, label }: { url: string; label: string },
  {
    now = Date.now(),
    fetchImpl,
    pageHash: lastHash = null,
    budget,
    full = false,
    apiKey = process.env.OPENAI_API_KEY,
    renderer,
  }: {
    now?: number
    fetchImpl?: typeof fetch
    /** The words of a page the AI read last, as pageTextHash has them. */
    pageHash?: string | null
    budget?: MenuReadBudget
    /** Check now: read by the AI whether or not the page changed. */
    full?: boolean
    apiKey?: string
    renderer?: ReturnType<typeof pageRenderer> | null
  } = {},
): Promise<WatchOutcome> {
  const categories = await listCategoriesUncached(community)
  const page = eventsPageOf(categories)
  if (!page) return { ok: false, error: 'The Events page is off' }
  const whenKey = whenFieldOf(page)!
  const hostKey = hostFieldsOf(page)[0] ?? null
  const linkKey = eventLinkFieldOf(page)

  const { timezone } = await readCommunity(community)
  const today = dayInTimezone(timezone, now)
  // Drawn in a browser always for Check now, by the nightly run's rules
  // for the run (nightDraw.ts).
  const drawer = renderer === undefined ? pageRenderer() : renderer
  const drawing = drawer?.render ? drawnInTurn(drawer.render, budget && !full ? budget : null) : null
  let read: SourceRead
  try {
    read = await readEventsSource(url, { timezone, today, fetchImpl, render: drawing?.render ?? null })
  } finally {
    await drawer?.close()
    drawing?.done()
  }
  // Not drawn for want of time or the browser: not the page's failure.
  if (!read.ok && drawing?.state.undrawn) return { ok: true, filed: 0, skipped: true }
  if (!read.ok) return { ok: false, error: read.error }

  // A page of words (eventsPageReader.ts): read by the AI when they
  // changed, as a shul's page or a menu is.
  let found = read.entries
  let kind = read.kind
  let pageHash: string | undefined
  if (read.text) {
    pageHash = pageTextHash(read.text)
    if (!full && lastHash === pageHash) return { ok: true, filed: 0, pageHash }
    if (!apiKey) return { ok: false, error: 'The AI isn’t set up to read this page' }
    if (budget && !full) {
      if (budget.aiReads <= 0) return { ok: true, filed: 0, skipped: true }
      budget.aiReads--
    }
    found = pageTextEntries(await readEventsPage(read.text, { title: read.title, apiKey, fetchImpl }), today)
    kind = 'events page'
  }
  const entries = found.map(({ url: link, ...e }) => {
    const own = ownLink(link, url)
    return own ? { ...e, url: own } : e
  })

  const resources = await listResourcesForAdmin(community)
  const websiteKey = new Map(categories.map((c) => [c.id, contactKeysOf(c.detailFields).website]))
  const places = resources
    .filter((r) => r.status === 'approved' && r.category !== page.id && websiteKey.get(r.category))
    .map((r) => ({ id: r.id, name: r.name, address: r.address, website: (r.details?.[websiteKey.get(r.category)!] as string | undefined) ?? null }))
  const host = hostOf(url, places)
  const onPageRows = resources.filter((r) => r.category === page.id && r.status === 'approved')
  const onPage = onPageRows.map((r) => ({ id: r.id, name: r.name, when: readWhen(r.details?.[whenKey]), hostId: hostKey ? (readHost(r.details?.[hostKey])?.id ?? null) : null, link: linkKey ? ((r.details?.[linkKey] as string | undefined) ?? null) : null }))

  const supabase = getAdminClient()
  const [earlierRead, waiting] = await Promise.all([
    readAll((from, to) => supabase
      .from('submission')
      .select('id,operation,status,target_id,payload')
      .eq('community_id', community)
      .eq('payload->event->>source', url)
      .order('id')
      .range(from, to)),
    newEventsWaiting(community, page.id, whenKey, hostKey),
  ])
  if (earlierRead.error) return { ok: false, error: `Couldn’t read earlier suggestions: ${earlierRead.error.message}` }
  if (!waiting.ok) return { ok: false, error: waiting.error }
  const earlier: EarlierEvent[] = (earlierRead.data as { id: string; operation: EarlierEvent['operation']; status: string; target_id: string | null; payload: Record<string, unknown> }[]).flatMap((r) => {
    const event = readEventFiled(r.payload?.event)
    return event ? [{ id: r.id, operation: r.operation, status: r.status, targetId: r.target_id, event }] : []
  })
  // This source's own are its earlier ones; the rest, from anyone (a
  // person, another calendar, a newsletter), it doesn't file again.
  const pending = waitingFromOthers(waiting.events, url)

  const plan = planEvents({ entries, today, earlier, onPage, pending, hostId: host?.id ?? null, links: !!linkKey })

  const by = { name: label }
  const source = { readBy: 'automatic', from: sourceFrom(label, kind), named: label, note: `From their ${kind === 'events page' ? 'events page' : 'calendar'}: ${url}` }
  const linked = (link: string | null | undefined) => (link && linkKey ? { link } : {})
  const filedAs = (entry: CalendarEntry, when: When): EventFiled => ({ source: url, title: entry.title, when, ...linked(entry.url) })
  const detailsOf = (entry: CalendarEntry, when: When) => ({
    [whenKey]: when,
    ...(host && hostKey ? { [hostKey]: { id: host.id, name: host.name } } : {}),
    ...(linkKey && entry.url ? { [linkKey]: entry.url } : {}),
  })
  const newEvent = (entry: CalendarEntry, when: When, alreadyListed: { id: string; name: string; date: string } | null, alsoWaiting: AlsoWaiting | null = null) =>
    ({
      category: page.id,
      name: entry.title,
      anchorId: 'community',
      distance: null,
      // A calendar gives no address; its host's is the likeliest (Dec 6).
      address: host?.address ?? '',
      phone: '',
      details: detailsOf(entry, when),
      submittedBy: by,
      source,
      event: filedAs(entry, when),
      ...(alreadyListed ? { alreadyListed } : {}),
      ...(alsoWaiting ? { alsoWaiting } : {}),
    }) as ResourceSubmission

  let filed = 0
  for (const c of plan.create) {
    await submitListingCreate(community, newEvent(c.entry, c.when, c.alreadyListed, c.alsoWaiting), source.note)
    filed++
  }
  for (const r of plan.replace) {
    if (await replacePendingSuggestion(community, r.id, newEvent(r.entry, r.when, null), source.note)) filed++
  }
  // A change to a listed event: its day or time (V5), or its own page (E1).
  const update = async (id: string, change: Record<string, unknown>, event: EventFiled) => {
    const row = onPageRows.find((r) => r.id === id)!
    await submitListingUpdate(
      community,
      row.id,
      {
        category: row.category,
        name: row.name,
        anchorId: row.anchor_id,
        distance: row.distance,
        address: row.address ?? '',
        phone: row.phone ?? '',
        details: { ...row.details, ...change },
        source,
        event,
      } as ResourceSubmission,
      source.note,
      by,
    )
    filed++
  }
  for (const m of plan.moved) {
    const link = linkKey && m.link ? m.link : null
    await update(m.event.id, { [whenKey]: m.when, ...(link ? { [linkKey!]: link } : {}) }, { source: url, title: m.event.title, when: m.when, ...linked(link) })
  }
  for (const r of plan.relinked) {
    await update(r.event.id, { [linkKey!]: r.link }, { source: url, title: r.event.title, when: r.event.when, link: r.link })
  }
  // An event the AI didn't list isn't taken as gone: a reading that
  // missed one would ask to remove it (the user: never confidently wrong).
  for (const g of read.text ? [] : plan.gone) {
    await submitListingDelete(community, g.id, 'No longer on their calendar', by, { source, event: { source: url, title: g.title, when: g.when } })
    filed++
  }

  return { ok: true, filed, check: { ...listCheck({ entries: plan.read, matching: plan.matching, findings: plan.differences.length, filed, differences: plan.differences }), from: kind === 'calendar' ? 'calendar' : 'page' }, ...(pageHash ? { pageHash } : {}) }
}
