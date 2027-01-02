import { reportServerError } from '@/lib/serverError'
import { GUIDE_PAGE_ERROR, isGuidePage } from '@/lib/guidePage'
import { adminRead } from '@/lib/adminRoute'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCategories } from '@/lib/categoryStore'
import { addWatch, getWatch, getWatchByUrl, listWatches, removeWatch, updateWatch } from '@/lib/watchStore'
import { runAndRecord } from '@/lib/watchRunner'
import { normalizeWatchUrl } from '@/lib/watches'
import { UUID } from '@/lib/itemMarkRoutes'
import { refuahHospitalId } from '@/lib/refuahWatch'
import { LISTING_PAGE_WATCH_CREATOR, listingPageLabel, pageReadsFor } from '@/lib/listingPageWatch'
import { answeredCheck, isEventsOnlyNewsletter, isIgnoredSender, isNewsletterWatch, isWaitingSender, NEWSLETTER_EVENTS_ONLY_CREATOR, NEWSLETTER_IGNORED_CREATOR, NEWSLETTER_NO_EVENTS_CREATOR, NEWSLETTER_WATCH_CREATOR, newsletterUrl, senderAddress } from '@/lib/newsletter'
import { readSenderEmail } from '@/lib/senderEmailRead'
import { isWatchPurpose, purposeInfo, sourceProblem } from '@/lib/watchPurposes'
import { enforceRateLimit } from '@/lib/rateLimit'
import { jobPageFor } from '@/lib/watchFindings'
import { jobsOff } from '@/lib/jobOff'
import { agencyNamed } from '@/lib/kosherAgencies'
import { DIRECTORY_CREATOR, PLACE_LIST_CREATOR } from '@/lib/placeListWatch'

// GET  /api/admin/watches — the "Watches" tab: every page this community's
//      guide reads on its own (watch, migration 070), and the listings a
//      page can be tied to, each with what its own page is read for
//      (`reads`: 'times', 'hours' or null). Admin only.
// GET  /api/admin/watches?off=1 — only the watches turned off on the
//      Watches tab, for a field's Watched box.
// POST /api/admin/watches  body: { action: 'add', purpose?, url, resourceId?, label?, forListing? }
//      `purpose` (watchPurposes.ts) is what the admin said it keeps
//      current: 'hours' is a listing's own page (as `forListing`),
//      'times' a shul's own page or calendar, or its newsletter's address,
//      'hospital' a Refuah page. A Status field's sources are set on its listing (/api/admin/watches/eruv).
//      Watches a new page and checks it once straight away, so the admin
//      sees at once whether the guide can read it. `forListing`: the page
//      is the listing's own (a shul's times, a mikvah's hours), read by the
//      AI for them whenever it changes (listingPageWatch.ts).
//      A shul's newsletter address ("office@shul.org") in place of a page,
//      with the shul it's from, watches that sender's emails (newsletter.ts).
// POST /api/admin/watches  body: { action: 'check' | 'pause' | 'resume' | 'remove', id }
//      'check' is the full check (the user, Oct 20): a shul's, mikvah's or
//      menu page is read by the AI whether or not it changed, what differs
//      is filed as the daily run would, and the watch keeps what it read
//      (`lastCheck`). Adding a watch checks it the same way. Both are
//      rate-limited: each can cost an AI read.
// POST /api/admin/watches  body: { action: 'link', id, resourceId, read? }
//      Ties a newsletter sender to its shul and turns it on: its next email
//      is read as it arrives, and Read now on the place reads the one waiting.
//      `read` (a sender's To do card, board N1) reads its latest email now.
// POST /api/admin/watches  body: { action: 'events-only', id }
//      A waiting sender that is no place's: read for the Events watch only,
//      starting with its latest email (board N2b).
// POST /api/admin/watches  body: { action: 'events-off' | 'events-on', id }
//      A newsletter stops or starts being read for events (board N6d's ✕,
//      and "+ Add a source" with its address). A shul's keeps its shul; an
//      events-only one is removed with 'remove'.
// POST /api/admin/watches  body: { action: 'ignore' | 'unignore', id }
//      A sender that isn't a shul: its emails are skipped. 'unignore' puts
//      it back in To do (the card's Undo). Removing a newsletter an admin
//      answered about keeps its sender, waiting and marked, so its next
//      email asks in To do and never links itself to a place (Dec 24).
// POST /api/admin/watches  body: { action: 'job-off' | 'job-on', kind }
//      Refused since Dec 24: a whole job on or off is the site owner's
//      (/api/admin/communities/:slug/watching).

// 300: a calendar PDF with a band across its days is read again a week at
// a time, after its whole read (calendarRows.ts): Hillcrest took ~56s here
// and ran out of 60 on a Vercel preview (Dec 20).
export const maxDuration = 300

/** Checks an admin can run in ten minutes. */
const CHECK_LIMIT = { limit: 20, windowSec: 600 }

export const GET = adminRead(async (request: Request, { community }) => {
  try {
    if (new URL(request.url).searchParams.has('off')) {
      const { watches } = await listWatches(community.slug)
      return Response.json({ ok: true, off: jobsOff(watches) })
    }
    const [{ watches, available }, listings, categories] = await Promise.all([
      listWatches(community.slug),
      listApprovedResources(community.slug, { withHidden: true }),
      listCategories(community.slug),
    ])
    const categoryOf = new Map(categories.map((c) => [c.id, c]))
    return Response.json({
      ok: true,
      available,
      watches,
      listings: listings
        .map((l) => {
          const category = categoryOf.get(l.category)
          // Where what's read for it waits: its job page, or the queue.
          const job = category ? (jobPageFor(community.slug, category)?.name ?? null) : null
          return { id: l.id, name: l.name, categoryLabel: category?.label ?? l.category, reads: (category && pageReadsFor(category)?.kind) ?? null, job }
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    })
  } catch (err) {
    reportServerError('[admin/watches] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the watches.'] }, { status: 502 })
  }
})

export const POST = adminRead(async (request: Request, { community, admin }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const action = body?.action
  // A check can have the AI read a page: a ceiling on how often.
  if (action === 'check' || action === 'add' || action === 'events-only' || (action === 'link' && body?.read === true)) {
    const limited = await enforceRateLimit(request, 'admin-watch-check', CHECK_LIMIT)
    if (limited) return limited
  }

  try {
    // A whole job on or off is the site owner's, from the owner's console
    // (the user, Dec 24; /api/admin/communities/:slug/watching).
    if (action === 'job-off' || action === 'job-on') return Response.json({ ok: false, errors: ['Only the site owner turns a watch on or off.'] }, { status: 403 })

    const listingIn = async (resourceId: unknown) =>
      typeof resourceId === 'string' && UUID.test(resourceId) && (await listApprovedResources(community.slug, { withHidden: true })).some((l) => l.id === resourceId)

    // What the admin said it's for: the source has to suit it.
    const purpose = action === 'add' && isWatchPurpose(body?.purpose) ? body.purpose : null
    if (body?.purpose !== undefined && action === 'add') {
      if (!purpose || purpose === 'eruv' || !purposeInfo(purpose).addable) return Response.json({ ok: false, errors: ['That can’t be added here.'] }, { status: 400 })
      const problem = sourceProblem(purpose, typeof body?.url === 'string' ? body.url : '')
      if (problem) return Response.json({ ok: false, errors: [problem] }, { status: 400 })
    }

    if (action === 'add' && typeof body?.url === 'string' && senderAddress(body.url) && !/^https?:/i.test(body.url.trim())) {
      if (!(await listingIn(body.resourceId))) return Response.json({ ok: false, errors: ['Pick the shul this newsletter is from.'] }, { status: 400 })
      const address = senderAddress(body.url)!
      const label = typeof body?.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 120) : address
      const added = await addWatch(community.slug, { kind: 'website', url: newsletterUrl(address), resourceId: body.resourceId as string, label, createdBy: NEWSLETTER_WATCH_CREATOR })
      if (added) return Response.json({ ok: true, watch: added })
      // One waiting to be linked (a new sender, or one taken off before)
      // is linked, as its To do card's Link does.
      const waiting = await getWatchByUrl(community.slug, newsletterUrl(address))
      if (!waiting || !isWaitingSender(waiting)) return Response.json({ ok: false, errors: ['The guide already has that newsletter.'] }, { status: 409 })
      const patch = { resourceId: body.resourceId as string, active: true }
      await updateWatch(community.slug, waiting.id, patch)
      return Response.json({ ok: true, watch: { ...waiting, ...patch } })
    }

    if (action === 'add') {
      const url = normalizeWatchUrl(typeof body?.url === 'string' ? body.url : '')
      if (!url) return Response.json({ ok: false, errors: ['That isn’t a web address.'] }, { status: 400 })
      const resourceId = typeof body?.resourceId === 'string' && body.resourceId ? body.resourceId : null
      // Refuah's pages build themselves in the browser: only a hospital's
      // own page can be read (from its data), and only against a hospital
      // in the guide (refuahWatch.ts).
      if (/^https?:\/\/([\w-]+\.)?refuah\.(com|lrbcol\.org)\//i.test(url)) {
        if (!refuahHospitalId(url)) {
          return Response.json({ ok: false, errors: ['Use the hospital’s own page on Refuah (refuah.com/hospitals/…), not a search.'] }, { status: 400 })
        }
        if (!resourceId) return Response.json({ ok: false, errors: ['Pick the hospital in the guide this Refuah page is for.'] }, { status: 400 })
      }
      if (resourceId) {
        const listings = await listApprovedResources(community.slug, { withHidden: true })
        if (!UUID.test(resourceId) || !listings.some((l) => l.id === resourceId)) {
          return Response.json({ ok: false, errors: ['That listing isn’t in this guide.'] }, { status: 400 })
        }
      }
      if (purpose === 'hospital' && !refuahHospitalId(url)) {
        return Response.json({ ok: false, errors: ['Use the hospital’s own page on Refuah (refuah.com/hospitals/…).'] }, { status: 400 })
      }
      let label = typeof body?.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 120) : null
      let createdBy = admin.email
      if (body?.forListing === true || purpose === 'times' || purpose === 'hours') {
        const listing = resourceId ? (await listApprovedResources(community.slug, { withHidden: true })).find((l) => l.id === resourceId) : undefined
        if (!listing) return Response.json({ ok: false, errors: ['Pick the shul or mikvah this page is for.'] }, { status: 400 })
        const category = (await listCategories(community.slug)).find((c) => c.id === listing.category)
        const reads = category && pageReadsFor(category)
        if (!reads) return Response.json({ ok: false, errors: ['That listing has no davening times or hours for its page to keep current.'] }, { status: 400 })
        if (purpose === 'times' && reads.kind !== 'times') return Response.json({ ok: false, errors: [`${listing.name} has no davening times to keep current.`] }, { status: 400 })
        if (purpose === 'hours' && reads.kind !== 'hours') return Response.json({ ok: false, errors: [`${listing.name} has no hours to keep current.`] }, { status: 400 })
        label ??= listingPageLabel(listing.name, reads)
        createdBy = LISTING_PAGE_WATCH_CREATOR
      }
      // A list of places: read by the one list reader, as one given in
      // Add's box is (placeListWatch.ts). Named for whose it is.
      if (purpose === 'kosher') {
        // `of`: one put back that wasn't a certifier's (Lists' Undo).
        const directory = body?.of === 'places'
        label ??= directory ? null : (agencyNamed(url)?.agency ?? null)
        createdBy = directory ? DIRECTORY_CREATOR : PLACE_LIST_CREATOR
      }
      if (isGuidePage(url)) return Response.json({ ok: false, errors: [GUIDE_PAGE_ERROR] }, { status: 400 })
      const added = await addWatch(community.slug, { kind: 'website', url, resourceId, label, createdBy })
      if (!added) return Response.json({ ok: false, errors: ['The guide already watches that page.'] }, { status: 409 })
      const { watch } = await runAndRecord(added, undefined, undefined, { full: true })
      return Response.json({ ok: true, watch })
    }

    const id = typeof body?.id === 'string' ? body.id : ''
    if (!UUID.test(id) || !['check', 'pause', 'resume', 'remove', 'link', 'ignore', 'unignore', 'events-only', 'events-off', 'events-on'].includes(String(action))) {
      return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
    }
    const existing = await getWatch(community.slug, id)
    if (!existing) return Response.json({ ok: false, errors: ['No such watch.'] }, { status: 404 })

    if (action === 'link') {
      if (!isNewsletterWatch(existing)) return Response.json({ ok: false, errors: ['Only a newsletter is linked to a shul here.'] }, { status: 400 })
      if (!(await listingIn(body?.resourceId))) return Response.json({ ok: false, errors: ['Pick the shul this newsletter is from.'] }, { status: 400 })
      // An events-only newsletter that turns out to be a shul's reads both.
      const patch = { resourceId: body!.resourceId as string, active: true, ...(isEventsOnlyNewsletter(existing) ? { createdBy: NEWSLETTER_WATCH_CREATOR } : {}) }
      await updateWatch(community.slug, id, patch)
      const watch = { ...existing, ...patch }
      const read = body?.read === true ? await readSenderEmail(community, watch) : null
      return Response.json({ ok: true, watch, read })
    }
    if (action === 'events-only') {
      if (!isWaitingSender(existing)) return Response.json({ ok: false, errors: ['Only a new newsletter is watched for events alone.'] }, { status: 400 })
      const patch = { createdBy: NEWSLETTER_EVENTS_ONLY_CREATOR, resourceId: null, active: true }
      await updateWatch(community.slug, id, patch)
      const watch = { ...existing, ...patch }
      return Response.json({ ok: true, watch, read: await readSenderEmail(community, watch) })
    }
    if (action === 'events-off' || action === 'events-on') {
      if (!isNewsletterWatch(existing) || !existing.resourceId) return Response.json({ ok: false, errors: ['Only a place’s newsletter is read for events or not.'] }, { status: 400 })
      const patch = { createdBy: action === 'events-off' ? NEWSLETTER_NO_EVENTS_CREATOR : NEWSLETTER_WATCH_CREATOR }
      await updateWatch(community.slug, id, patch)
      return Response.json({ ok: true, watch: { ...existing, ...patch } })
    }
    if (action === 'unignore') {
      if (!isIgnoredSender(existing)) return Response.json({ ok: false, errors: ['That sender isn’t ignored.'] }, { status: 400 })
      // Asked again in To do, and never linked to a place on its own.
      const patch = { createdBy: NEWSLETTER_WATCH_CREATOR, resourceId: null, active: false, lastCheck: answeredCheck(existing.lastCheck, new Date().toISOString()) }
      await updateWatch(community.slug, id, patch)
      return Response.json({ ok: true, watch: { ...existing, ...patch } })
    }
    if (action === 'ignore') {
      if (!isNewsletterWatch(existing) && !isIgnoredSender(existing)) {
        return Response.json({ ok: false, errors: ['Only a newsletter sender is skipped here.'] }, { status: 400 })
      }
      const patch = { createdBy: NEWSLETTER_IGNORED_CREATOR, resourceId: null, active: false }
      await updateWatch(community.slug, id, patch)
      return Response.json({ ok: true, watch: { ...existing, ...patch } })
    }
    if (action === 'remove') {
      // A newsletter an admin answered about (a place's, events only, or
      // ignored) is kept, waiting and marked: forgotten, its next email
      // would be a new sender's, and could link itself to a place
      // (newsletterRun.ts). Its next email asks in To do, as before.
      if (existing.url.startsWith('mailto:') && (isIgnoredSender(existing) || (isNewsletterWatch(existing) && !isWaitingSender(existing)))) {
        await updateWatch(community.slug, id, { createdBy: NEWSLETTER_WATCH_CREATOR, resourceId: null, active: false, pageHash: null, lastCheck: answeredCheck(null, new Date().toISOString()) })
        return Response.json({ ok: true })
      }
      await removeWatch(community.slug, id)
      return Response.json({ ok: true })
    }
    if (action === 'pause' || action === 'resume') {
      await updateWatch(community.slug, id, { active: action === 'resume' })
      return Response.json({ ok: true, watch: { ...existing, active: action === 'resume' } })
    }
    const { watch } = await runAndRecord(existing, undefined, undefined, { full: true })
    return Response.json({ ok: true, watch })
  } catch (err) {
    reportServerError('[admin/watches] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not save that.'] }, { status: 502 })
  }
})
