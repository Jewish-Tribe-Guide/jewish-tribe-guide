import { reportServerError } from '@/lib/serverError'
import { adminRead } from '@/lib/adminRoute'
import { addWatch, getWatch, listWatches, updateWatch } from '@/lib/watchStore'
import { runAndRecord } from '@/lib/watchRunner'
import { normalizeWatchUrl, type Watch } from '@/lib/watches'
import { UUID } from '@/lib/itemMarkRoutes'
import { enforceRateLimit } from '@/lib/rateLimit'
import { GUIDE_PAGE_ERROR, isGuidePage } from '@/lib/guidePage'
import { EVENTS_SOURCE_CREATOR, isEventsSourceWatch } from '@/lib/eventsSource'
import { previewEventsSource } from '@/lib/eventsRun'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { readSenderEmail } from '@/lib/senderEmailRead'
import {
  NEWSLETTER_EVENTS_ONLY_CREATOR,
  NEWSLETTER_WATCH_CREATOR,
  isEventsOnlyNewsletter,
  isIgnoredSender,
  isNewsletterWatch,
  isWaitingSender,
  newsletterUrl,
  readsEvents,
  senderAddress,
} from '@/lib/newsletter'

// GET /api/admin/watches/events — the Events job page's sources (board V2d,
//     Dec 6): the calendars and events pages the watch reads, each with its
//     name, address and last read. They are the watch's own, not a place's.
//     Beside them, each newsletter read for events (board N6d, Dec 7): a
//     place's, by its place's name, and the events-only ones, by sender.
//
// POST /api/admin/watches/events
//     { action: 'preview', url }  Add a source's look before it's added
//         (V2e, V2f): the page's name and how many events coming up it
//         would send to To do. Files nothing.
//     { action: 'add', url, label? }  adds the source, named by its page's
//         title unless the admin named it, and reads it once, so its
//         events wait in To do straight away.
//     { action: 'rename', id, label }  Edit: the source's name.
//     { action: 'add-email', address, label? }  "+ Add a source" with an email
//         address (N6d): a place's newsletter we have is read for events
//         again; a sender waiting in To do, an ignored one or a new
//         address becomes an events-only newsletter.
// Read now and Remove are POST /api/admin/watches, as for any watch.
// Admin only.

export const maxDuration = 60

const CHECK_LIMIT = { limit: 20, windowSec: 600 }

export type EventsSourceLine = Pick<Watch, 'id' | 'url' | 'active' | 'lastRunAt' | 'lastError'> & { label: string; read: string | null }

const lineOf = (w: Watch): EventsSourceLine => ({
  id: w.id,
  url: w.url,
  label: w.label || w.url,
  active: w.active,
  lastRunAt: w.lastRunAt,
  lastError: w.lastError,
  read: w.lastCheck?.from === 'calendar' ? 'calendar' : w.lastCheck?.from === 'page' ? 'events page' : null,
})

/** A newsletter on the Events watch: "Mekor Habracha newsletter", "Email ·
 *  read Dec 7". `eventsOnly` says what its ✕ does: an events-only one is
 *  removed, a place's stops being read for events and keeps its place. */
export type EventsNewsletterLine = { id: string; label: string; address: string; readAt: string | null; eventsOnly: boolean }

/** The newsletters the Events watch reads, each named. */
async function newsletterLines(community: string, watches: readonly Watch[]): Promise<EventsNewsletterLine[]> {
  const reading = watches.filter((w) => w.active && isNewsletterWatch(w) && readsEvents(w) && (w.resourceId || isEventsOnlyNewsletter(w)))
  const names = reading.some((w) => w.resourceId) ? new Map((await listResourcesForAdmin(community)).map((r) => [r.id, r.name])) : new Map<string, string>()
  return reading
    .map((w) => {
      const address = w.url.replace(/^mailto:/, '')
      const place = w.resourceId ? names.get(w.resourceId) : null
      return { id: w.id, label: place ? `${place} newsletter` : w.label || address, address, readAt: w.pageChangedAt ?? null, eventsOnly: !w.resourceId }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
}

export const GET = adminRead(async (_request: Request, { community }) => {
  try {
    const { watches } = await listWatches(community.slug)
    const newsletters = await newsletterLines(community.slug, watches)
    return Response.json({ ok: true, sources: watches.filter(isEventsSourceWatch).map(lineOf), newsletters }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    reportServerError('[admin/watches/events] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the sources.'] }, { status: 502 })
  }
})

const nameOf = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : null)

export const POST = adminRead(async (request: Request, { community }) => {
  const body = await request.json().catch(() => null)
  const action = body?.action
  try {
    if (action === 'preview' || action === 'add') {
      const limited = await enforceRateLimit(request, 'admin-watch-check', CHECK_LIMIT)
      if (limited) return limited
      const url = normalizeWatchUrl(typeof body?.url === 'string' ? body.url : '')
      if (!url) return Response.json({ ok: false, errors: ['That isn’t a web address.'] }, { status: 400 })
      if (isGuidePage(url)) return Response.json({ ok: false, errors: [GUIDE_PAGE_ERROR] }, { status: 400 })
      if (action === 'preview') {
        const read = await previewEventsSource(community.slug, url)
        return Response.json(read.ok ? { ok: true, url, title: read.title, kind: read.kind, found: read.found } : { ok: false, errors: [read.error] })
      }
      let label = nameOf(body?.label)
      if (!label) {
        const read = await previewEventsSource(community.slug, url)
        label = read.ok ? read.title : url
      }
      const added = await addWatch(community.slug, { kind: 'website', url, resourceId: null, label, createdBy: EVENTS_SOURCE_CREATOR })
      if (!added) return Response.json({ ok: false, errors: ['The guide already reads that page.'] }, { status: 409 })
      const { watch } = await runAndRecord(added, undefined, undefined, { full: true })
      return Response.json({ ok: true, source: lineOf(watch) })
    }
    if (action === 'add-email') {
      const address = senderAddress(typeof body?.address === 'string' ? body.address : '')
      if (!address) return Response.json({ ok: false, errors: ['That isn’t an email address.'] }, { status: 400 })
      const url = newsletterUrl(address)
      const { watches } = await listWatches(community.slug)
      const known = watches.find((w) => w.url.toLowerCase() === url && (isNewsletterWatch(w) || isIgnoredSender(w)))
      if (known && isNewsletterWatch(known) && known.resourceId) {
        if (readsEvents(known)) return Response.json({ ok: false, errors: ['The guide already reads that newsletter.'] }, { status: 409 })
        await updateWatch(community.slug, known.id, { createdBy: NEWSLETTER_WATCH_CREATOR })
        return Response.json({ ok: true, eventsOn: known.id })
      }
      if (known && isEventsOnlyNewsletter(known)) return Response.json({ ok: false, errors: ['The guide already reads that newsletter.'] }, { status: 409 })
      if (known && (isWaitingSender(known) || isIgnoredSender(known))) {
        const patch = { createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, resourceId: null, active: true }
        await updateWatch(community.slug, known.id, patch)
        await readSenderEmail(community, { ...known, ...patch })
        return Response.json({ ok: true, eventsOnly: known.id })
      }
      const added = await addWatch(community.slug, { kind: 'website', url, resourceId: null, label: nameOf(body?.label) ?? address, createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR })
      if (!added) return Response.json({ ok: false, errors: ['The guide already reads that newsletter.'] }, { status: 409 })
      return Response.json({ ok: true, eventsOnly: added.id })
    }
    if (action === 'rename') {
      const id = typeof body?.id === 'string' ? body.id : ''
      const label = nameOf(body?.label)
      if (!UUID.test(id) || !label) return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
      const existing = await getWatch(community.slug, id)
      if (!existing || !isEventsSourceWatch(existing)) return Response.json({ ok: false, errors: ['That source isn’t in this guide.'] }, { status: 404 })
      await updateWatch(community.slug, id, { label })
      return Response.json({ ok: true, source: lineOf({ ...existing, label }) })
    }
    return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
  } catch (err) {
    reportServerError('[admin/watches/events] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not save that.'] }, { status: 502 })
  }
})
