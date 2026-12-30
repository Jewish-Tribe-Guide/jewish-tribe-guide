import { reportServerError } from '@/lib/serverError'
import { adminRead, adminWrite } from '@/lib/adminRoute'
import { getAdminClient } from '@/lib/supabase/admin'
import { getListReads, listWatches } from '@/lib/watchStore'
import { listCategories } from '@/lib/categoryStore'
import { jobFindings } from '@/lib/watchFindingStore'
import type { Finding } from '@/lib/watchFindings'
import { isKosherJobCategory, kosherCounts, kosherListName, kosherPlaces, type KeptList } from '@/lib/kosherJob'
import { isPlaceListWatch, listOfWatchName, type KeptListPlace, type ListListing } from '@/lib/placeListWatch'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { UUID } from '@/lib/itemMarkRoutes'
import { listApprovedResources, listResourcesForAdmin } from '@/lib/resourceStore'
import { approveOwn, approveSubmission, rejectSubmission, submitListingDelete, submitListingUpdate } from '@/lib/submissionStore'
import { kosherBoxKeys, renamedTo } from '@/lib/kosherBox'
import type { ResourceSubmission } from '@/types'
import { readAll } from '@/lib/readAll'

// GET /api/admin/watches/kosher — the Kosher certification page (step 5,
//     Oct 21): the community's certifier lists, as their last read kept
//     them on their watches, and every food place in the guide with the
//     lists that name it (kosherJob.ts). Nothing outside is read: until
//     Dec 30 three lists were read here by parsers written for their
//     pages, afresh on every visit once they moved to the one list reader.
//     What a list would change is the card its night's read filed: each
//     comes with its place, as `findings` (watchFindings.ts), and `others`
//     holds any that match no place (a new place's, among them).
//     Drawn as each place's Kosher box (kosherBox.ts, Oct 22): the food
//     categories come too, each place with its box's values now, each
//     finding with what it would make them (`values`), and a new place's
//     address and category.
//     `?item=<id>`: one place's listing and category, for its box's Edit.
//
// POST /api/admin/watches/kosher — what the page does to a listing beyond
//     a finding's Use this / Keep (Oct 22), each filed as the list's own
//     suggestion and approved at once, so the listing's history says so:
//     { action: 'renamed', id }  a "gone" finding whose list now has a
//         place by a near name: the listing takes that name and its page
//         on the list, keeps its hechsher, and the finding closes.
//     { action: 'archive', id }  a finding that leaves no hechsher: the
//         listing is archived, and the finding closes.
//     { action: 'edit', id, details }  Edit on a removal: the Kosher box
//         as the admin left it (only its fields), and the removal closes.
//     Admin only.

export const maxDuration = 60

const pick = (d: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => k in d).map((k) => [k, d[k]]))

export const GET = adminRead(async (request: Request, { community }) => {
  try {
    const slug = community.slug
    const itemId = new URL(request.url).searchParams.get('item')
    if (itemId !== null) {
      if (!UUID.test(itemId)) return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
      const categories = await listCategories(slug)
      const item = (await listApprovedResources(slug, { withHidden: true })).find((l) => l.id === itemId)
      const category = item && categories.find((c) => c.id === item.category && isKosherJobCategory(c))
      if (!item || !category) return Response.json({ ok: false, errors: ['That place isn’t in this guide.'] }, { status: 404 })
      return Response.json({ ok: true, item, category })
    }
    const supabase = getAdminClient()
    const kosherCategoriesRead = listCategories(slug)
    const listings = listResourcesForAdmin(slug)
    const [{ watches, available }, listReads, everyListing, [categories, { findings, decided }]] = await Promise.all([
      listWatches(slug),
      getListReads(slug),
      // The one read every Watches job shares (approvedIn's comment).
      listings,
      // What the lists filed, waiting here to compare (watchFindings.ts).
      Promise.all([kosherCategoriesRead, jobFindings(slug, 'kosher', kosherCategoriesRead, listings)]),
    ])
    const food = categories.filter(isKosherJobCategory)
    const foodIds = new Set(food.map((c) => c.id))
    const listingRows = everyListing.filter((r) => foodIds.has(r.category))

    // Each list, with the places its last read kept. A paused one isn't
    // compared.
    const listWatches_ = watches.filter((w) => isPlaceListWatch(w) && w.label)
    const kept: KeptList[] = listWatches_.map((w) => ({ id: w.id, who: w.label!, url: w.url, entries: w.active ? ((listReads.get(w.id)?.entries as KeptListPlace[] | undefined) ?? null) : null }))
    const places = kosherPlaces({ listings: listingRows as unknown as ListListing[], categories, lists: kept })

    const lists = listWatches_.map((w) => ({
      list: w.id,
      name: kosherListName(w.label!),
      url: w.url,
      watch: w,
      // Its latest run failing: the places are the last ones it read, and
      // why it couldn't read again is said.
      error: w.active && w.failingSince ? w.lastError : null,
      entries: (listReads.get(w.id)?.entries.length ?? w.lastCheck?.list?.listed) ?? null,
      updated: null,
    }))

    // Each finding beside its place: a listing's by its id. One that
    // matches none (a new place's, or its place is gone) waits on its own.
    const placed = new Set<string>()
    const take = (match: (f: Finding) => boolean) =>
      findings.filter((f) => {
        if (placed.has(f.id) || !match(f)) return false
        placed.add(f.id)
        return true
      })
    // Each Kosher box as the listing has it, and as each finding would make it.
    const boxKeys = new Map(food.map((c) => [c.id, kosherBoxKeys(c)]))
    const details = new Map(listingRows.map((l) => [l.id, (l.details ?? {}) as Record<string, unknown>]))
    // What each waiting card would send, for its box's values.
    const ids = findings.map((f) => f.id)
    const sent = new Map<string, Record<string, unknown>>()
    if (ids.length) {
      const { data, error } = await readAll((from, to) => supabase.from('submission').select('id,payload').eq('community_id', slug).in('id', ids).order('id').range(from, to))
      if (error) throw new Error(error.message)
      for (const s of (data ?? []) as { id: string; payload: Record<string, unknown> }[]) sent.set(s.id, s.payload)
    }
    const withValues = (f: Finding): Finding & { address?: string; category?: string } => {
      const payload = sent.get(f.id)
      if (!payload || f.operation === 'delete') return f
      return {
        ...f,
        values: (payload.details ?? {}) as Record<string, unknown>,
        ...(f.operation === 'create' ? { address: String(payload.address ?? ''), category: String(payload.category ?? '') } : {}),
      }
    }
    const withFindings = places.map((p) => {
      const own = take((f) => f.targetId === p.id).map(withValues)
      return {
        ...p,
        href: routes.listing(slug, p.category, listingSlug(p)),
        box: pick(details.get(p.id) ?? {}, boxKeys.get(p.category) ?? []),
        findings: own,
        waiting: own.length,
        decided: decided.get(p.id) ?? null,
      }
    })
    const others = findings.filter((f) => !placed.has(f.id)).map(withValues)
    const counts = kosherCounts(withFindings, lists.filter((l) => l.error).length)

    return Response.json({
      ok: true,
      available,
      categories: food,
      lists,
      counts: { ...counts, toCheck: counts.toCheck + others.length },
      places: withFindings,
      others,
    })
  } catch (err) {
    reportServerError('[admin/watches/kosher] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the kosher lists.'] }, { status: 502 })
  }
})

/** The community's pages with a Hechsher field: the places this page is for. */
const foodPages = async (slug: string) => new Set((await listCategories(slug)).filter(isKosherJobCategory).map((c) => c.id))

/** A card one of the community's lists filed, by how its watch signs. */
const fromAList = (by: string) => listOfWatchName(by) !== null

/** A finding decided by what was just done: closed. The change is on by
 *  now, so a failure here is said rather than answered as one (Nov 21, the
 *  save survey). Doing it again finishes it: see `archived` below. */
async function closeFinding(id: string, slug: string, admin: string): Promise<void> {
  try {
    await rejectSubmission(id, slug, admin)
  } catch (err) {
    reportServerError(`[admin/watches/kosher] the change is on, but its finding (${id}) couldn’t be closed`, err)
  }
}

type Row = { id: string; category: string; name: string; address: string | null; phone: string | null; anchor_id: string; distance: number | null; details: Record<string, unknown> | null; status: string }

/** The listing, as one of the lists suggests it now: filed under the
 *  list's name and approved at once, so its history says where it came from. */
async function saveAsTheList(slug: string, row: Row, by: string, change: { name?: string; details: Record<string, unknown> }, note: string, admin: string): Promise<void> {
  const payload: ResourceSubmission = {
    category: row.category,
    name: change.name ?? row.name,
    anchorId: row.anchor_id,
    distance: row.distance,
    address: row.address ?? '',
    phone: row.phone ?? '',
    details: change.details,
  } as ResourceSubmission
  const filed = await submitListingUpdate(slug, row.id, payload, note, { name: by })
  // Approved at once, or taken back out: never left in the queue (approveOwn).
  await approveOwn(filed, slug, admin)
}

export const POST = adminWrite(async (request: Request, { community, admin }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const action = String(body?.action ?? '')
  const id = typeof body?.id === 'string' ? body.id : typeof body?.resourceId === 'string' ? body.resourceId : ''
  if (!['renamed', 'archive', 'edit'].includes(action) || !UUID.test(id)) return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })

  try {
    const slug = community.slug
    const supabase = getAdminClient()
    const food = await foodPages(slug)
    const anyListing = async (resourceId: string): Promise<Row | null> => {
      const { data, error } = await supabase.from('resource').select('*').eq('community_id', slug).eq('id', resourceId).maybeSingle()
      if (error) throw new Error(error.message)
      return data && food.has((data as Row).category) ? (data as Row) : null
    }
    const listing = async (resourceId: string): Promise<Row | null> => {
      const row = await anyListing(resourceId)
      return row?.status === 'approved' ? row : null
    }

    // A finding of one of the lists', still waiting.
    const { data: found, error } = await supabase.from('submission').select('id,operation,target_id,payload,note,status,submitted_by').eq('community_id', slug).eq('id', id).maybeSingle()
    if (error) throw new Error(error.message)
    const by = (found?.submitted_by as { name?: string } | null)?.name ?? ''
    if (!found || found.status !== 'pending' || !found.target_id || !fromAList(by)) {
      return Response.json({ ok: false, errors: ['That suggestion isn’t waiting any more.'] }, { status: 409 })
    }
    const row = await listing(found.target_id)
    if (!row) {
      // Archived already, its finding still waiting: an archive whose
      // finding didn't close. Archiving again closes it.
      if (action === 'archive' && (await anyListing(found.target_id))?.status === 'archived') {
        await rejectSubmission(found.id, slug, admin.email)
        return Response.json({ ok: true })
      }
      return Response.json({ ok: false, errors: ['That place isn’t in this guide.'] }, { status: 404 })
    }

    if (action === 'edit') {
      const edited = body?.details && typeof body.details === 'object' && !Array.isArray(body.details) ? (body.details as Record<string, unknown>) : null
      const category = (await listCategories(slug)).find((c) => c.id === row.category)
      const keys = category ? kosherBoxKeys(category) : []
      if (found.operation !== 'delete' || !edited || !keys.length) return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
      await saveAsTheList(slug, row, by, { details: { ...row.details, ...pick(edited, keys) } }, `Its Kosher box, as an admin left it: ${found.note ?? ''}`.trim(), admin.email)
    } else if (action === 'renamed') {
      const to = found.operation === 'delete' ? renamedTo([found.note ?? '']) : null
      if (!to) return Response.json({ ok: false, errors: ['The list has no place by a near name.'] }, { status: 400 })
      await saveAsTheList(slug, row, by, { name: to.name, details: { ...row.details, k: to.url } }, `Renamed on ${listOfWatchName(by) ?? 'its certifier'}’s list: "${to.name}" (${to.url})`, admin.email)
    } else {
      // Archive: a finding that leaves it no hechsher. A removal already
      // proposes it; an edit's is filed as one.
      if (found.operation === 'update') {
        const filed = await submitListingDelete(slug, row.id, found.note, { name: by })
        await approveOwn(filed, slug, admin.email)
      } else if (found.operation === 'delete') {
        await approveSubmission(found.id, slug, admin.email)
      } else {
        return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
      }
    }
    if (!(action === 'archive' && found.operation === 'delete')) await closeFinding(found.id, slug, admin.email)
    return Response.json({ ok: true })
  } catch (err) {
    reportServerError('[admin/watches/kosher] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not save that.'] }, { status: 502 })
  }
})
