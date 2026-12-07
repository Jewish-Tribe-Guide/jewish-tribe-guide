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

// GET /api/admin/watches/events — the Events job page's sources (board V2d,
//     Dec 6): the calendars and events pages the watch reads, each with its
//     name, address and last read. They are the watch's own, not a place's.
//
// POST /api/admin/watches/events
//     { action: 'preview', url }  Add a source's look before it's added
//         (V2e, V2f): the page's name and how many events coming up it
//         would send to To do. Files nothing.
//     { action: 'add', url, label? }  adds the source, named by its page's
//         title unless the admin named it, and reads it once, so its
//         events wait in To do straight away.
//     { action: 'rename', id, label }  Edit: the source's name.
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

export const GET = adminRead(async (_request: Request, { community }) => {
  try {
    const { watches } = await listWatches(community.slug)
    return Response.json({ ok: true, sources: watches.filter(isEventsSourceWatch).map(lineOf) }, { headers: { 'Cache-Control': 'no-store' } })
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
