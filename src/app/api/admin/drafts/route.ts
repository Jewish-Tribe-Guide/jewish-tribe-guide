import { after } from 'next/server'
import { adminRead } from '@/lib/adminRoute'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { canAskGoogle } from '@/lib/googlePlaces'
import { websiteKeyOf } from '@/lib/googleJob'
import { draftFieldsOf, readDraft } from '@/lib/placeDraft'
import { draftReach, fillDraft, findGiven, type DraftReach, type DraftSubmission, type FoundPlace, type KnownPlace } from '@/lib/placeDraftRun'
import { enforceRateLimit } from '@/lib/rateLimit'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { reportServerError } from '@/lib/serverError'
import { listPendingSubmissions, submitListingCreate } from '@/lib/submissionStore'
import { draftList, withCertifier } from '@/lib/placeListDraft'
import { updateCategory } from '@/lib/categoryStore'
import { revalidatePublicContent } from '@/lib/revalidateContent'
import { readPlaceList } from '@/lib/placeListRead'
import { agencyNamed } from '@/lib/kosherAgencies'
import { isKosherListWatch } from '@/lib/kosherListWatch'
import { EVENTS_SOURCE_CREATOR } from '@/lib/eventsSource'
import { previewEventsSource } from '@/lib/eventsRun'
import { whenFieldOf } from '@/lib/whenField'
import { addWatch, listWatches } from '@/lib/watchStore'
import { runAndRecord } from '@/lib/watchRunner'
import { kindForUrl, normalizeWatchUrl } from '@/lib/watches'
import type { CategoryConfig } from '@/lib/categories'
import type { Community } from '@/lib/communityStore'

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
// - any other list of places is read now, and each place the guide lacks
//   is drafted (placeListDraft.ts). It isn't read again after that.
// Both show in Places, under Lists, but for the last.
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

const known = (id: string, name: string, details: Record<string, unknown> | null | undefined, category: CategoryConfig | undefined): KnownPlace => {
  const d = details ?? {}
  const key = category ? websiteKeyOf(category) : undefined
  const placeId = d.verifiedPlaceId ?? d.placeId
  return { id, name, placeId: typeof placeId === 'string' ? placeId : null, website: key && typeof d[key] === 'string' ? (d[key] as string) : null }
}

/** The draft with Google's facts alone, when the reading ran out of time:
 *  the site is said to be unread, not to have refused. */
async function unread(found: FoundPlace, community: Community, reach: DraftReach): Promise<DraftSubmission> {
  const d = await fillDraft({ ...found, home: null }, { community }, { ...reach, open: async () => null })
  const said = (why: string) => why.replace('It wouldn’t open, so nothing was read from it', 'Reading it took too long, so nothing was read from it').replace('Its website wouldn’t open', 'Its website took too long to read')
  return { ...d, draft: { ...d.draft, look: d.draft.look.map((l) => ({ ...l, why: said(l.why) })) } }
}

/** A list's places are read in full until this long after it was given,
 *  then filed with their own sites unread, and none started after the stop. */
const LIST_QUICK_MS = 150_000
const LIST_STOP_MS = 225_000

export const POST = adminRead(async (request: Request, { community, admin }) => {
  const body = (await request.json().catch(() => null)) as { given?: unknown; page?: unknown } | null
  const given = typeof body?.given === 'string' ? body.given.trim().slice(0, 500) : ''
  if (!given) return Response.json({ ok: false, errors: ['Nothing was given.'] }, { status: 400 })
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey || !canAskGoogle()) return Response.json({ ok: false, errors: ['The readers aren’t set up here.'] }, { status: 503 })
  const limited = await enforceRateLimit(request, 'admin-draft', LIMIT)
  if (limited) return limited

  const [categories, rows, pending] = await Promise.all([listCategoriesUncached(community.slug), listResourcesForAdmin(community.slug), listPendingSubmissions(community.slug)])
  const byId = new Map(categories.map((c) => [c.id, c]))
  const listed = rows.filter((r) => r.status === 'approved' || r.status === 'archived').map((r) => known(r.id, r.name, r.details as Record<string, unknown>, byId.get(r.category)))
  const waiting = pending
    .filter((s) => s.operation === 'create' && s.target_type === 'listing')
    .map((s) => {
      const p = s.payload as { name?: string; category?: string; details?: Record<string, unknown> }
      return known(s.id, p.name ?? '', p.details, byId.get(p.category ?? ''))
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
        if (!categories.some((c) => c.active !== false && whenFieldOf(c))) return Response.json({ ok: true, state: 'no-events' })
        after(async () => {
          try {
            const read = await previewEventsSource(community.slug, url)
            const added = await addWatch(community.slug, { kind: 'website', url, resourceId: null, label: read.ok ? read.title : url, createdBy: EVENTS_SOURCE_CREATOR })
            if (added) await runAndRecord(added, undefined, undefined, { full: true })
          } catch (err) {
            reportServerError('[admin/drafts] could not add the calendar:', err)
          }
        })
        return Response.json({ ok: true, state: 'calendar', given: url })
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
      const who = agencyNamed(`${got.name} ${url}`)?.agency ?? got.name
      const started = Date.now()
      const page = got.home
      handed = true
      after(async () => {
        try {
          // Its certifier becomes one of the page's choices, so its places
          // can say it (placeListDraft's withCertifier). The one thing this
          // route changes that a visitor can see: a new choice to filter by.
          const more = withCertifier(categories, who)
          if (more) {
            await updateCategory(community.slug, more.category.id, { fields: more.category.detailFields })
            await revalidatePublicContent({ communities: [community.slug] })
          }
          await draftList(
            { who, url, page },
            { community, categories: more ? categories.map((c) => (c.id === more.category.id ? more.category : c)) : categories, listed, waiting },
            { ...reach, readList: (w, u, text) => readPlaceList(w, u, text, { apiKey }) },
            { quickAfter: started + LIST_QUICK_MS, stopAfter: started + LIST_STOP_MS, file: async (d) => void (await submitListingCreate(community.slug, d)) },
          )
        } catch (err) {
          reportServerError('[admin/drafts] could not draft the list:', err)
        } finally {
          await reach.close?.().catch(() => {})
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
        await submitListingCreate(community.slug, filled)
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

