import { isEruv } from '@/lib/eruv'
import { reportServerError } from '@/lib/serverError'
import { adminRead } from '@/lib/adminRoute'
import { listEruvimForAdmin, saveEmailRead, updateEruv, type AdminEruv } from '@/lib/eruvStore'
import { keptEmailSays } from '@/lib/eruvEmail'
import { readAndSaveMap, readEruvNow } from '@/lib/eruvReadNow'
import { readEruvEdit } from '@/lib/eruvEdit'
import { findEruvStatusPages } from '@/lib/eruvFind'
import { previewEruv, type PreviewAsk } from '@/lib/eruvSiteRead'
import { pageRenderer } from '@/lib/renderPage'
import { enforceRateLimit } from '@/lib/rateLimit'
import { addWatch, getWatchByUrl, listWatches, updateWatch } from '@/lib/watchStore'
import { answeredCheck, NEWSLETTER_WATCH_CREATOR, newsletterUrl } from '@/lib/newsletter'
import { runAndRecord } from '@/lib/watchRunner'
import { ERUV_WEBSITE_CREATOR, eruvWebsiteUrl, eruvWebsiteWatchChanges, isEruvWebsiteWatch } from '@/lib/eruvWebsite'
import type { EruvJobLoaded } from '@/lib/eruvJob'
import { jobFindings } from '@/lib/watchFindingStore'
import { listCategoriesUncached } from '@/lib/categoryStore'

// GET /api/admin/watches/eruv — the Watches tab's Eruv status page (Oct 22,
//     eruvJob.ts): every eruv, what its website says waiting on its
//     listing (eruvWebsiteRun.ts), and its website's watch. Admin only. What it
//     changes goes through the routes every page uses: the eruv's own
//     (below), its watch's (/api/admin/watches), and Use this,
//     Edit and Keep the listing (/api/admin/submissions/:id).
//
// POST /api/admin/watches/eruv  body: { action: 'read', id }
//     Read them now: reads the eruv's website, giving it its watch first
//     when the daily run hasn't yet (syncEruvWebsiteWatches does the same).
//     A paused one isn't read.
//     | { action: 'save', id, edit }
//     where a listing's Status and Map are read from (eruvEdit.ts). A new
//     map address is read at once.
//     | { action: 'check', id }
//     reads its status page and its map now, and an email from it that's
//     waiting for an admin again.
//     | { action: 'email-says', id, says: 'up' | 'down' | 'neither' }
//     an admin reading the email from it the guide couldn't (eruvEmail.ts):
//     its status from that email, live at once, or the email put away.
//     | { action: 'find', id }
//     "Find it on its website" (step 5, Oct 21): the pages on its website
//     that say it's up or down, offered for the admin to pick (eruvFind.ts).
//     Nothing is saved: a status goes live with no approval.
//     | { action: 'preview', status?, maps?, website?, find? }
//     a place that isn't in the guide yet, or a suggested change to one
//     (boards H3, H6, Dec 1): its status page and maps read now, and what
//     wasn't given looked for on its website (eruvSiteRead.ts). No id:
//     nothing is saved, and the links are a visitor's or an admin's.
//
// Until Nov 30 all but 'read' were /api/admin/eruvim's, with an Add and a
// Remove of their own; a listing with a Status or Map is added and removed
// as every listing is (tracker 110).

export const maxDuration = 60

/** Website searches an admin can run in ten minutes, as for a watch's check. */
const FIND_LIMIT = { limit: 20, windowSec: 600 }

async function one(community: string, id: string): Promise<AdminEruv | null> {
  return (await listEruvimForAdmin(community)).eruvim.find((e) => isEruv(e, id)) ?? null
}

export const GET = adminRead(async (request: Request, { community }) => {
  try {
    // Its website's findings are suggestions on its listing (tracker 110),
    // read as every job's are.
    const [{ eruvim, available }, { watches }, { findings }] = await Promise.all([
      listEruvimForAdmin(community.slug),
      listWatches(community.slug),
      jobFindings(community.slug, 'eruv', listCategoriesUncached(community.slug)),
    ])
    const body: EruvJobLoaded = { available, timezone: community.timezone, eruvim, findings, watches: watches.filter(isEruvWebsiteWatch) }
    return Response.json({ ok: true, ...body })
  } catch (err) {
    reportServerError('[admin/watches/eruv] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the eruvim.'] }, { status: 502 })
  }
})

export const POST = adminRead(async (request: Request, { community }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const bad = (msg: string) => Response.json({ ok: false, errors: [msg] }, { status: 400 })
  if (body?.action === 'preview') return preview(request, body)
  if (typeof body?.id !== 'string') return bad('Unknown action.')
  if (body.action !== 'read') return sourceAction(request, community, body as Record<string, unknown> & { id: string })
  try {
    const [{ eruvim }, { watches }] = await Promise.all([listEruvimForAdmin(community.slug), listWatches(community.slug)])
    const id = body.id
    const eruv = eruvim.find((e) => isEruv(e, id))
    if (!eruv) return bad('No such eruv.')
    const url = eruvWebsiteUrl(eruv.website)
    if (!url) return bad('It has no website in the guide.')
    let watch = watches.find((w) => isEruvWebsiteWatch(w) && w.url === url) ?? null
    if (!watch) {
      const [add] = eruvWebsiteWatchChanges([eruv], watches).add
      if (!add) return bad('Another watch already reads its website.')
      watch = await addWatch(community.slug, { kind: 'website', url: add.url, resourceId: null, label: add.label, createdBy: ERUV_WEBSITE_CREATOR })
      if (!watch) throw new Error('The watch wasn’t added.')
    }
    if (!watch.active) return Response.json({ ok: true, watch })
    const { watch: read } = await runAndRecord(watch)
    return Response.json({ ok: true, watch: read })
  } catch (err) {
    reportServerError('[admin/watches/eruv] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not read its website.'] }, { status: 502 })
  }
})

/** A sender an admin took off a place: waiting, marked as answered. */
async function keepAnswered(community: string, address: string): Promise<void> {
  const url = newsletterUrl(address)
  const watch = (await addWatch(community, { kind: 'website', url, resourceId: null, label: address, createdBy: NEWSLETTER_WATCH_CREATOR, active: false })) ?? (await getWatchByUrl(community, url))
  if (watch) await updateWatch(community, watch.id, { lastCheck: answeredCheck(watch.lastCheck, new Date().toISOString()) })
}

const link = (v: unknown): string | undefined => (typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim()) && v.length <= 600 ? v.trim() : undefined)
const FINDS = ['status', 'map', 'phone', 'alerts'] as const

/** Reading links before they're the guide's: nothing saved. */
async function preview(request: Request, body: Record<string, unknown>): Promise<Response> {
  const maps = Array.isArray(body.maps) ? body.maps.map(link).filter((u): u is string => !!u).slice(0, 2) : []
  const ask: PreviewAsk = {
    status: link(body.status),
    maps,
    website: link(body.website),
    find: Array.isArray(body.find) ? FINDS.filter((k) => (body.find as unknown[]).includes(k)) : [],
  }
  if (!ask.status && maps.length === 0 && !(ask.website && ask.find!.length)) return Response.json({ ok: false, errors: ['Nothing to read.'] }, { status: 400 })
  const limited = await enforceRateLimit(request, 'admin-eruv-preview', FIND_LIMIT)
  if (limited) return limited
  // A website that turns a plain request away is drawn in a browser, as
  // the watches draw one; the browser starts only if a page needs it.
  const drawer = pageRenderer()
  try {
    const render = drawer.render
    return Response.json({ ok: true, ...(await previewEruv(ask, render ? { render: (url) => render(url) } : {})) })
  } catch (err) {
    reportServerError('[admin/watches/eruv] preview failed:', err)
    return Response.json({ ok: false, errors: ['Could not read it.'] }, { status: 502 })
  } finally {
    await drawer.close().catch(() => {})
  }
}

/** Where its Status and Map are read from, and reading them now. */
async function sourceAction(request: Request, community: { slug: string; timezone: string }, body: Record<string, unknown> & { id: string }): Promise<Response> {
  const { action, id } = body
  const bad = (msg: string) => Response.json({ ok: false, errors: [msg] }, { status: 400 })
  try {
    const eruv = id ? await one(community.slug, id) : null
    if (!eruv) return bad('No such place.')

    if (action === 'save') {
      const read = readEruvEdit(body.edit)
      if (!read.ok) return bad(read.error)
      await updateEruv(community.slug, id, read.edit, eruv)
      // Its status email taken off: the sender is kept, waiting and marked,
      // so its next email asks on the listing and never links itself again
      // (newsletterRun.ts, Dec 24).
      if ('statusEmail' in read.edit && eruv.statusEmail && read.edit.statusEmail !== eruv.statusEmail) await keepAnswered(community.slug, eruv.statusEmail)
      // A new map address is read at once: nothing else reads it till night,
      // and the public route only serves what's saved.
      if (read.edit.lineUrl && read.edit.lineUrl !== eruv.lineUrl) await readAndSaveMap(community.slug, await one(community.slug, id))
      return Response.json({ ok: true, eruv: await one(community.slug, id) })
    }
    if (action === 'email-says') {
      const says = body.says
      if (says !== 'up' && says !== 'down' && says !== 'neither') return bad('Say up, down or neither.')
      if (!eruv.statusEmailKept) return bad('There’s no email from it waiting.')
      await saveEmailRead(community.slug, id, keptEmailSays(eruv.statusEmailKept, says, community.timezone), null)
      return Response.json({ ok: true, eruv: await one(community.slug, id) })
    }
    if (action === 'find') {
      if (!eruv.website) return bad('It has no website in the guide. Give its status page instead.')
      const limited = await enforceRateLimit(request, 'admin-eruv-find', FIND_LIMIT)
      if (limited) return limited
      const found = await findEruvStatusPages(eruv.website)
      if ('error' in found) return Response.json({ ok: true, found: [], error: `Its website, ${eruv.website}, wouldn’t open: ${found.error}` })
      return Response.json({ ok: true, found: found.found, error: null })
    }
    if (action === 'check') {
      await readEruvNow(community.slug, community.timezone, eruv)
      return Response.json({ ok: true, eruv: await one(community.slug, id) })
    }
    return bad('Unknown action.')
  } catch (err) {
    reportServerError('[admin/watches/eruv] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not save that.'] }, { status: 502 })
  }
}
