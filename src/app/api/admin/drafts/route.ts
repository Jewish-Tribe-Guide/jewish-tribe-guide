import { after } from 'next/server'
import { adminRead } from '@/lib/adminRoute'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { canAskGoogle } from '@/lib/googlePlaces'
import { draftFieldsOf, readDraft } from '@/lib/placeDraft'
import { draftReach, fillDraft, findGiven, lookAtGiven } from '@/lib/placeDraftRun'
import { fillDraftUnread as unread, knownPlace as known, withSaid } from '@/lib/placeDraftParts'
import { enforceRateLimit } from '@/lib/rateLimit'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { reportServerError } from '@/lib/serverError'
import { listPendingSubmissions, submitListingCreate } from '@/lib/submissionStore'
import { withCertifier } from '@/lib/placeListDraft'
import { PLACE_LIST_CREATOR } from '@/lib/placeListWatch'
import { updateCategory } from '@/lib/categoryStore'
import { revalidatePublicContent } from '@/lib/revalidateContent'
import { agencyNamed } from '@/lib/kosherAgencies'
import { isKosherListWatch } from '@/lib/kosherListWatch'
import { EVENTS_SOURCE_CREATOR } from '@/lib/eventsSource'
import { previewEventsSource } from '@/lib/eventsRun'
import { whenFieldOf } from '@/lib/whenField'
import { addWatch, listWatches, removeWatch } from '@/lib/watchStore'
import { NO_PLACES_READ } from '@/lib/placeListRun'
import { runAndRecord } from '@/lib/watchRunner'
import { kindForUrl, normalizeWatchUrl } from '@/lib/watches'

// /api/admin/drafts — a whole draft listing from one thing given (Dec 24;
// placeDraftRun.ts). The user: "an admin gives one thing and approves a
// finished listing … that really is the product".
//
// POST { given, page? }: finds the place (Google, a second or two) and
// answers at once with what it found, or why not. The reading (its own
// site, the AI readers; a minute or two) goes on after the answer, and
// files a new place in To do, for a person to approve: nothing goes on the
// guide from here. `page`: the page the admin picked, after "which-page".
//
// A list or a calendar goes in the same box (the user, Dec 24: "isn't it
// all just adding one link?"):
// - a calendar (known by its address) is added as the events reader's
//   source, and its events arrive in To do as they always have;
// - a list the nightly job knows how to read (Keystone-K's, Mekor
//   Habracha's, KCL's) is added for it to read, as Lists' own Add does;
// - any other list of places is kept too, and read now by the AI
//   (placeListRun.ts): each place the guide lacks is drafted
//   (placeListDraft.ts), and it is read again each night its words change.
// All three show in Places, under Lists.
//
// GET: the drafts waiting in To do, for the Add box's "Sent today".
//
// adminRead, though the POST files a submission: a waiting submission
// changes nothing a visitor sees, so no public page goes stale. The one
// exception invalidates for itself: a given list's certifier added to a
// page's choices.

// The reading draws pages in a browser and asks the AI several times.
export const maxDuration = 300

/** The reading, given this long; then what Google gave is filed alone. */
const READ_MS = 240_000
const LIMIT = { limit: 30, windowSec: 600 }
// A look is one page opened at most, and one is made per thing typed.
const LOOK_LIMIT = { limit: 120, windowSec: 600 }

export const POST = adminRead(async (request: Request, { community, admin }) => {
  const body = (await request.json().catch(() => null)) as { given?: unknown; page?: unknown; look?: unknown; note?: unknown } | null
  const given = typeof body?.given === 'string' ? body.given.trim().slice(0, 500) : ''
  if (!given) return Response.json({ ok: false, errors: ['Nothing was given.'] }, { status: 400 })
  // What the admin wrote beside it: kept with each draft, for To do.
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : ''
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey || !canAskGoogle()) return Response.json({ ok: false, errors: ['The readers aren’t set up here.'] }, { status: 503 })
  // A look before sending (the green line): files nothing, asks Google
  // nothing, and opens the page only when a website was given.
  if (body?.look === true) {
    const slow = await enforceRateLimit(request, 'admin-draft-look', LOOK_LIMIT)
    if (slow) return slow
    const peek = draftReach(apiKey, community)
    try {
      return Response.json({ ok: true, look: await lookAtGiven(given, peek.open, peek.pageIs) })
    } finally {
      await peek.close?.().catch(() => {})
    }
  }
  const limited = await enforceRateLimit(request, 'admin-draft', LIMIT)
  if (limited) return limited

  const [categories, rows, pending] = await Promise.all([listCategoriesUncached(community.slug), listResourcesForAdmin(community.slug), listPendingSubmissions(community.slug)])
  const byId = new Map(categories.map((c) => [c.id, c]))
  const listed = rows.filter((r) => r.status === 'approved' || r.status === 'archived').map((r) => known(r.id, r.name, r.details as Record<string, unknown>, byId.get(r.category), { address: r.address, phone: r.phone }))
  const waiting = pending
    .filter((s) => s.operation === 'create' && s.target_type === 'listing')
    .map((s) => {
      const p = s.payload as { name?: string; category?: string; address?: string; phone?: string; details?: Record<string, unknown> }
      return known(s.id, p.name ?? '', p.details, byId.get(p.category ?? ''), { address: p.address, phone: p.phone })
    })

  const reach = draftReach(apiKey, community)
  let handed = false
  try {
    const got = await findGiven(given, { community, categories, listed, waiting, page: typeof body?.page === 'string' ? body.page : null }, reach)
    if (!got.ok && (got.why === 'calendar' || got.why === 'list')) {
      const url = normalizeWatchUrl(got.why === 'calendar' ? got.url : got.home.url)
      if (!url) return Response.json({ ok: true, state: 'wont-open' })
      const { watches } = await listWatches(community.slug)
      const same = (a: string) => a.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '') === url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
      if (watches.some((w) => w.active && same(w.url))) return Response.json({ ok: true, state: 'have-list' })
      if (got.why === 'calendar') {
        // Every guide has a page of events, hidden until it's wanted
        // (eventsPage.ts). Giving a calendar is wanting it: the page is
        // switched on, and the answer says so (the rehearsal, Dec 24: a
        // new guide refused its first calendar).
        let turnedOn: string | undefined
        if (!categories.some((c) => c.active !== false && whenFieldOf(c))) {
          const hidden = categories.find((c) => whenFieldOf(c))
          const on = hidden && (await updateCategory(community.slug, hidden.id, { active: true }))
          if (!on) return Response.json({ ok: true, state: 'no-events' })
          await revalidatePublicContent({ communities: [community.slug] })
          turnedOn = on.pluralLabel || on.label
        }
        after(async () => {
          try {
            const read = await previewEventsSource(community.slug, url)
            const added = await addWatch(community.slug, { kind: 'website', url, resourceId: null, label: read.ok ? read.title : url, createdBy: EVENTS_SOURCE_CREATOR })
            if (added) await runAndRecord(added, undefined, undefined, { full: true })
          } catch (err) {
            reportServerError('[admin/drafts] could not add the calendar:', err)
          }
        })
        return Response.json({ ok: true, state: 'calendar', given: url, ...(turnedOn ? { turnedOn } : {}) })
      }
      // A list the nightly job reads with its own tested reader.
      if (isKosherListWatch({ kind: kindForUrl(url), url })) {
        after(async () => {
          try {
            const added = await addWatch(community.slug, { kind: kindForUrl(url), url, resourceId: null, label: null, createdBy: admin.email })
            if (added) await runAndRecord(added, undefined, undefined, { full: true })
          } catch (err) {
            reportServerError('[admin/drafts] could not add the list:', err)
          }
        })
        return Response.json({ ok: true, state: 'list-added', name: got.name, given: url })
      }
      // Any other list of places: kept, and read now by the reader every
      // list gets (placeListRun.ts). Each place the guide lacks is drafted,
      // and the list is read again each night its words change.
      const who = agencyNamed(`${got.name} ${url}`)?.agency ?? got.name
      after(async () => {
        try {
          // Its certifier becomes one of the page's choices, so its places
          // can say it (placeListDraft's withCertifier). The one thing this
          // route changes that a visitor can see: a new choice to filter by.
          const more = withCertifier(categories, who)
          for (const page of more) await updateCategory(community.slug, page.category.id, { fields: page.category.detailFields })
          if (more.length) await revalidatePublicContent({ communities: [community.slug] })
          const added = await addWatch(community.slug, { kind: kindForUrl(url), url, resourceId: null, label: who, createdBy: PLACE_LIST_CREATOR })
          if (!added) return
          const { outcome } = await runAndRecord(added, undefined, undefined, { full: true })
          // Taken for a list, and not one place could be read from it (a
          // directory of certifiers, given in a city never read, Dec 26):
          // not kept as a source that fails every night, and the choice
          // added for it is taken back.
          if (!outcome.ok && outcome.error === NO_PLACES_READ) {
            await removeWatch(community.slug, added.id)
            for (const page of more) {
              const was = categories.find((c) => c.id === page.category.id)
              if (was) await updateCategory(community.slug, was.id, { fields: was.detailFields })
            }
            if (more.length) await revalidatePublicContent({ communities: [community.slug] })
          }
        } catch (err) {
          reportServerError('[admin/drafts] could not read the list:', err)
        }
      })
      return Response.json({ ok: true, state: 'list', name: who, given: url })
    }
    if (!got.ok) return Response.json({ ok: true, state: got.why, ...('name' in got && got.name ? { name: got.name } : {}), ...('id' in got ? { id: got.id } : {}) })
    const { found } = got
    // Short descriptions people wrote here, for the reader to write like.
    const short = draftFieldsOf(found.category).short?.key
    const shortExamples = short
      ? rows.filter((r) => r.status === 'approved' && r.category === found.category.id && typeof (r.details as Record<string, unknown>)?.[short] === 'string' && (r.details as Record<string, string>)[short].trim()).slice(0, 25).map((r) => `- ${r.name}: ${(r.details as Record<string, string>)[short]}`).join('\n')
      : ''
    handed = true
    after(async () => {
      try {
        const timedOut = new Promise<null>((done) => setTimeout(() => done(null), READ_MS))
        const filled = (await Promise.race([fillDraft(found, { community, shortExamples }, reach).catch((err) => (reportServerError('[admin/drafts] reading failed:', err), null)), timedOut])) ?? (await unread(found, community, reach))
        await submitListingCreate(community.slug, withSaid(filled, note))
      } catch (err) {
        reportServerError('[admin/drafts] could not file the draft:', err)
      } finally {
        await reach.close?.().catch(() => {})
      }
    })
    return Response.json({ ok: true, state: 'reading', name: found.name, address: found.address, page: found.category.pluralLabel ?? found.category.label })
  } finally {
    if (!handed) await reach.close?.().catch(() => {})
  }
})

export const GET = adminRead(async (_request: Request, { community }) => {
  const pending = await listPendingSubmissions(community.slug)
  const drafts = pending.flatMap((s) => {
    const draft = s.operation === 'create' ? readDraft((s.payload as { draft?: unknown }).draft) : null
    if (!draft) return []
    const p = s.payload as { name?: string }
    return [{ id: s.id, given: draft.given, name: p.name ?? '', look: draft.look.length, at: s.created_at }]
  })
  return Response.json({ ok: true, drafts })
})

