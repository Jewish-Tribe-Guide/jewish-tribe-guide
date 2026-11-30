import { isEruv } from './eruv'
import { reportServerError } from '@/lib/serverError'
import { AsyncLocalStorage } from 'node:async_hooks'
import { SYNC_INTERNAL_FIELDS } from './syncFields'
import { adminEruvStatus, adminMapLine, isMapLineShaped, keepMapSource, keepStatusSource, readEruvStatus } from './eruvFieldTypes'
import { MENU_LINK_KEY, keepsMenuLink, readMenuLink } from './menuLink'
import { getAdminClient } from './supabase/admin'
import { listCategories, createCategory, getCategoryById } from './categoryStore'
import { isCategorySyncEligible, type CategoryConfig } from './categories'
import { canAskGoogle, fetchPlaceSync, findPlaceStatus, namesOverlap, OWNABLE_SYNC_FIELDS, type OwnableSyncField } from './googlePlaces'
import { KEYSTONE_WATCH_NAME } from './keystoneWatch'
import { MEKOR_WATCH_NAME } from './mekorWatch'
import { upsertTags } from './tagStore'
import { geocode } from './geo'
import { addedItems, goneItemsKept, itemFieldKeys, nextItemGone, nextItemSeen, normalizeEmail, sourceOfSubmission, type ActivityInput } from './activity'
import { recordActivity } from './activityStore'
import { newListingFacts, visitorChanges, type ChangePart } from './changeParts'
import { normalizeRow, validateSubmission } from './resourceStore'
import { withReviewEdits } from './reviewEdits'
import { isCommunityEdit, statedSource, submissionSource } from './submissionSource'
import { withSourceBoxDated } from './boxDates'
import { rebasePart } from './timesParts'
import { rebaseSection } from './hoursSections'
import { schedulesKey } from './schedules'
import { addEruv, listEruvimForAdmin, removeEruv, updateEruv } from './eruvStore'
import { sourceKind } from './watchPurposes'
import { eruvAsDecided, type EruvSuggestion } from './eruvSuggestion'
import { eruvPageOwnFields } from './eruvFields'
import { keepOnly } from './watchFindings'
import { editedFields, onListingNow } from './editedFields'
import { approvingPart, leavingPart, reviewParts } from './reviewParts'
import { readAll } from './readAll'
import { patchListing } from './listingPatch'
import type {
  ResourceRow,
  ResourceSubmission,
  SubmissionRow,
  SubmissionStatus,
  EnrichedSubmission,
  CategorySubmissionPayload,
} from '@/types'

// ── One read of a category per approval (Nov 20) ────────────────────────────
// An approval read the listing's category up to six times (its edit, the
// Google fields, the item dates, the tag vocabulary, what changed), one
// round trip each. Within one approval it doesn't change, so the first
// read answers the rest. Scoped to the approval (approveSubmission runs in
// its own), so nothing outlives it; outside one, a plain read.
const categoryReads = new AsyncLocalStorage<Map<string, Promise<CategoryConfig | null>>>()

function categoryOf(community: string, id: string): Promise<CategoryConfig | null> {
  const memo = categoryReads.getStore()
  if (!memo) return getCategoryById(community, id)
  const key = `${community}\u0000${id}`
  let read = memo.get(key)
  if (!read) {
    read = (async () => getCategoryById(community, id))()
    memo.set(key, read)
    // A failed read is asked again by the next caller, not handed on.
    read.catch(() => memo.delete(key))
  }
  return read
}

// ── Reads (admin) ────────────────────────────────────────────────────────────

// Pending submissions, newest first, each enriched with the current target row
// (for update/delete) so the admin UI can show a before → after diff.
export async function listPendingSubmissions(community: string): Promise<EnrichedSubmission[]> {
  return listSubmissionsByStatus(community, 'pending')
}

// Submissions in a given status, each enriched the same way as
// listPendingSubmissions — used both by the moderation queue (pending) and
// the admin's read-only history view (approved/rejected), so someone can see
// what was decided and when after the fact. Pending has no reviewed_at yet,
// so it orders by created_at (oldest waiting first isn't the goal here,
// newest submitted first is); approved/rejected order by reviewed_at, most
// recently decided first — that's what "what just happened" means.
//
// `page` (History, Nov 20): `limit` of them, decided before `before` (the
// last one shown). Live Philly had 1,253 approved changes, every one read
// and matched to its listing each time History opened. Ties on
// reviewed_at are broken by id, so a page never repeats or skips one.
export type HistoryCursor = { at: string; id: string }
export async function listSubmissionsByStatus(
  community: string,
  status: SubmissionStatus,
  page?: { limit: number; before?: HistoryCursor },
): Promise<EnrichedSubmission[]> {
  const supabase = getAdminClient()

  const decided = status !== 'pending'
  let query = supabase
    .from('submission')
    .select('*')
    .eq('community_id', community)
    .eq('status', status)
    .order(decided ? 'reviewed_at' : 'created_at', { ascending: false })
  if (decided && page) {
    query = query.order('id', { ascending: false })
    if (page.before) {
      const { at, id } = page.before
      query = query.or(`reviewed_at.lt."${at}",and(reviewed_at.eq."${at}",id.lt."${id}")`)
    }
    query = query.limit(page.limit)
  }
  // Unpaged (To do, and a status read whole): every row, not the first
  // 1,000 (readAll.ts). Ties broken by id so no row moves between pages.
  const { data, error } = page && decided ? await query : await readAll((from, to) => query.order('id', { ascending: false }).range(from, to))

  if (error) throw new Error(`Failed to load submissions: ${error.message}`)
  const all = data as SubmissionRow[]

  // Resolve category labels for display.
  const categories = await listCategories(community)
  // What a watch found is here too, beside what people send in: To do
  // groups by what's decided, not by who sent it (the admin redesign's
  // brief). It also waits on its place's own screen, with Compare.
  const submissions = all
  const labelById = new Map(categories.map((c) => [c.id, c.label]))
  const categoryLabel = (s: SubmissionRow, current: ResourceRow | null): string | undefined => {
    if (s.target_type === 'category') return (s.payload as CategorySubmissionPayload).label
    if (s.target_type === 'eruv') return 'Eruv'
    const slug = (s.payload as { category?: string }).category ?? current?.category
    return slug ? labelById.get(slug) ?? slug : undefined
  }

  const targetIds = [...new Set(submissions.filter((s) => s.target_type === 'listing').map((s) => s.target_id).filter(Boolean))] as string[]
  let byId = new Map<string, ResourceRow>()
  if (targetIds.length > 0) {
    const { data: current, error: curErr } = await supabase
      .from('resource')
      .select('*')
      .eq('community_id', community)
      .in('id', targetIds)
    if (curErr) throw new Error(`Failed to load current rows: ${curErr.message}`)
    byId = new Map((current as ResourceRow[]).map((r) => [r.id, r]))
  }

  // An eruv suggestion is read against the eruv as it is now.
  // By either id: one sent before eruvs were listings names the old one.
  const eruvim = submissions.some((s) => s.target_type === 'eruv') ? (await listEruvimForAdmin(community)).eruvim : []

  return submissions.map((s) => {
    if (s.target_type === 'eruv') {
      // A new eruv is read against nothing, even once one of its name is
      // added: it's what was suggested, not a change to that one.
      const e = s.operation === 'create' ? undefined : eruvim.find((x) => isEruv(x, (s.payload as Partial<EruvSuggestion>).eruvId ?? ''))
      return { ...s, current: null, categoryLabel: categoryLabel(s, null), currentEruv: e ? { name: e.name, covers: e.covers, website: e.website, hotline: e.hotline, alertsUrl: e.alertsUrl, ...(e.details && { details: e.details }) } : null }
    }
    const current = s.target_id ? byId.get(s.target_id) ?? null : null
    // A pending edit as approving it would go on the listing now: only its
    // own fields (editedFields.ts), so it never shows another's undone.
    const fields = categories.find((c) => c.id === current?.category)?.detailFields
    const pendingEdit = status === 'pending' && s.operation === 'update' && s.target_type === 'listing' && current
    const onNow = pendingEdit && current && fields
      ? (onListingNow(s.payload as unknown as ResourceSubmission, current, fields) as unknown as Record<string, unknown>)
      : s.payload
    // A shul's part, within its field: only its part, the rest of the
    // times as the listing has them now, as approving it puts them
    // (rebasePart, below). Else a week the listing corrected since the
    // read shows as changed back (Nov 11, Mekor Habracha's 7pm Friday).
    const part = pendingEdit ? statedSource(s.payload)?.part : undefined
    const details = (onNow as { details?: Record<string, unknown> }).details
    const payload = part && current && details ? { ...onNow, details: rebasePart(part, current.details ?? {}, details) } : onNow
    return { ...s, payload, current, categoryLabel: categoryLabel(s, current) }
  })
}

// ── Writes (public submissions) ──────────────────────────────────────────────
// NOTE: there is no `submitCategoryCreate` — suggesting a new category is no
// longer a public path (see src/app/api/submissions/route.ts). `applyCategory`
// below still exists to let moderators approve/reject any older `category`
// submissions still sitting in the queue.

function listingColumns(payload: ResourceSubmission) {
  return {
    category: payload.category,
    name: payload.name.trim(),
    anchor_id: payload.anchorId,
    distance: payload.distance,
    address: payload.address.trim(),
    phone: payload.phone?.trim() || null,
    details: payload.details ?? {},
  }
}

// Like listingColumns, but ensures details.geo (coordinates) is populated —
// the directory sorts listings by straight-line miles from the visitor's typed
// address, computed client-side from this geo. Uses coordinates captured
// client-side from the address autocomplete when available; otherwise geocodes
// the address server-side.
async function listingColumnsWithGeo(payload: ResourceSubmission) {
  const cols = listingColumns(payload)
  let geo = payload.geo ?? null
  if (!geo && payload.address?.trim()) {
    geo = await geocode(payload.address)
  }
  return {
    ...cols,
    details: geo ? { ...cols.details, geo } : cols.details,
  }
}

// Records a proposed NEW listing (operation=create, target_type=listing).
export async function submitListingCreate(
  community: string,
  payload: ResourceSubmission,
  note: string | null = null,
): Promise<SubmissionRow> {
  return insertSubmission({
    community_id: community,
    operation: 'create',
    target_type: 'listing',
    target_id: null,
    payload: payload as unknown as Record<string, unknown>,
    note,
    submitted_by: payload.submittedBy ?? null,
  })
}

// Records a proposed EDIT to an existing listing.
export async function submitListingUpdate(
  community: string,
  targetId: string,
  payload: ResourceSubmission,
  note: string | null,
  submittedBy: { name?: string; email?: string } | null,
): Promise<SubmissionRow> {
  // The fields it changes, against the listing as it is now: approving it
  // changes only those (editedFields.ts). Never what the sender said.
  const sent: ResourceSubmission = { ...payload }
  delete sent.editedFields
  const { data: row } = await getAdminClient().from('resource').select('*').eq('community_id', community).eq('id', targetId).maybeSingle()
  const category = row ? await categoryOf(community, (row as ResourceRow).category) : null
  const filed: ResourceSubmission = row && category ? { ...sent, editedFields: editedFields(normalizeRow(row as ResourceRow), sent, category.detailFields) } : sent
  return insertSubmission({
    community_id: community,
    operation: 'update',
    target_type: 'listing',
    target_id: targetId,
    payload: filed as unknown as Record<string, unknown>,
    note,
    submitted_by: submittedBy,
  })
}

/** A pending suggestion said again better: the same part of a shul's
 *  times read more fully off another page (listingPageRun.ts). Only while
 *  it's pending, so one an admin decided meanwhile stays as decided. */
export async function replacePendingSuggestion(community: string, id: string, payload: ResourceSubmission, note: string | null): Promise<boolean> {
  const { data, error } = await getAdminClient()
    .from('submission')
    .update({ payload: payload as unknown as Record<string, unknown>, note })
    .eq('community_id', community)
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')
  if (error) throw new Error(`Couldn’t update the suggestion: ${error.message}`)
  return (data ?? []).length > 0
}

// Records a suggested fix to an eruv's listing (eruvSuggestion.ts).
export async function submitEruvUpdate(
  community: string,
  suggestion: EruvSuggestion,
  note: string | null,
  submittedBy: { name?: string; email?: string } | null,
): Promise<SubmissionRow> {
  return insertSubmission({
    community_id: community,
    operation: 'update',
    target_type: 'eruv',
    target_id: null,
    payload: suggestion as unknown as Record<string, unknown>,
    note,
    submitted_by: submittedBy,
  })
}

// Records a new eruv, as a visitor suggests it (newEruv.ts).
export async function submitEruvCreate(
  community: string,
  suggestion: EruvSuggestion,
  note: string | null,
  submittedBy: { name?: string; email?: string } | null,
): Promise<SubmissionRow> {
  return insertSubmission({
    community_id: community,
    operation: 'create',
    target_type: 'eruv',
    target_id: null,
    payload: suggestion as unknown as Record<string, unknown>,
    note,
    submitted_by: submittedBy,
  })
}

// Records a report that a listing should be removed (operation=delete).
// Fetches the listing's name + category first so the notification email can
// display them — the payload is otherwise empty for delete submissions.
export async function submitListingDelete(
  community: string,
  targetId: string,
  note: string | null,
  submittedBy: { name?: string; email?: string } | null,
): Promise<SubmissionRow> {
  const { data: existing } = await getAdminClient()
    .from('resource')
    .select('name, category')
    .eq('community_id', community)
    .eq('id', targetId)
    .single()

  return insertSubmission({
    community_id: community,
    operation: 'delete',
    target_type: 'listing',
    target_id: targetId,
    payload: existing ? { name: existing.name, category: existing.category } : {},
    note,
    submitted_by: submittedBy,
  })
}

/** The "+ Add" box asks for an email once, after its last Send (agreed
 *  Oct 5), so it's added to what that box already filed. Only to
 *  suggestions read by AI, still waiting, with no email yet, sent within the
 *  hour: the ids are what the box was handed back, and this can't touch
 *  anything else. Returns how many it reached. */
export async function attachSubmitterEmail(community: string, ids: string[], email: string): Promise<number> {
  if (ids.length === 0) return 0
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { data, error } = await getAdminClient()
    .from('submission')
    .update({ submitted_by: { email } })
    .eq('community_id', community)
    .in('id', ids)
    .eq('status', 'pending')
    .is('submitted_by', null)
    .gte('created_at', since)
    .eq('payload->source->>readBy', 'ai')
    .select('id')
  if (error) throw new Error(`Failed to add the email: ${error.message}`)
  return (data ?? []).length
}

async function insertSubmission(row: {
  community_id: string
  operation: SubmissionRow['operation']
  target_type: SubmissionRow['target_type']
  target_id: string | null
  payload: Record<string, unknown>
  note: string | null
  submitted_by: { name?: string; email?: string } | null
}): Promise<SubmissionRow> {
  const { data, error } = await getAdminClient()
    .from('submission')
    .insert({ ...row, status: 'pending' })
    .select('*')
    .single()

  if (error) throw new Error(`Failed to save submission: ${error.message}`)
  return data as SubmissionRow
}

// Creates a pending deletion submission triggered by the Google sync job when
// it detects businessStatus=CLOSED_PERMANENTLY. Returns the new submission, or
// null if a pending deletion already exists for this listing (idempotent across
// repeated weekly syncs). `community` is the target listing's own community —
// the sync job scans every community's listings, so this must come from the
// resource row it found, never a default.
export async function submitGoogleClosure(community: string, targetId: string): Promise<SubmissionRow | null> {
  const supabase = getAdminClient()

  // Idempotency guard — skip if there is already a pending delete for this row.
  const { data: existing } = await supabase
    .from('submission')
    .select('id')
    .eq('target_id', targetId)
    .eq('operation', 'delete')
    .eq('status', 'pending')
    .maybeSingle()
  if (existing) return null

  const { data: resource } = await supabase
    .from('resource')
    .select('name, category')
    .eq('community_id', community)
    .eq('id', targetId)
    .single()

  return insertSubmission({
    community_id: community,
    operation: 'delete',
    target_type: 'listing',
    target_id: targetId,
    payload: resource ? { name: resource.name, category: resource.category } : {},
    note: 'Google Places reports this business as permanently closed.',
    submitted_by: { name: 'Google Places (automated)' },
  })
}

// ── Moderation (admin) ───────────────────────────────────────────────────────

// Approves a submission and APPLIES its change to the live tables, then marks it
// approved. Returns the updated submission. `community`, when given, has to
// match the submission's own community_id — `id` alone is a real UUID
// primary key on this table (no composite key the way category/form get),
// so without this an admin authorized for one community could approve/
// reject a DIFFERENT community's queue entry by id alone, e.g. via a direct
// API call rather than through that community's own moderation queue UI.
//
// `reviewedBy`: the acting admin's own verified email (from
// getAdminUserForCommunity at the call site), recorded alongside
// reviewed_at so the moderation history can answer "who approved this" —
// see the reviewed_by migration's own comment.
/** An admin's fixes that can't be applied: not a listing, unreadable, or
 *  leaving the listing invalid. The message is for the admin. */
export class ReviewEditError extends Error {}

const ALREADY_DECIDED = 'This change has already been decided.'

// `edited`, when given: the admin's copy of the listing, fixed in the opened
// card before approving (reviewEdits.ts). It's what goes live, and it's
// saved on the submission with a record of what the admin changed.
// `only`, instead: the lines of a watch's finding the admin ticked on its job
// page (watchFindings.ts); every other line stays as the listing says now,
// recorded the same way.
/** A listing's suggestions waiting in the queue, oldest first. */
export async function pendingForListing(community: string, listingId: string): Promise<{ id: string; payload: unknown }[]> {
  const { data, error } = await getAdminClient()
    .from('submission')
    .select('id, payload')
    .eq('community_id', community)
    .eq('target_id', listingId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw new Error(`Couldn’t read the queue: ${error.message}`)
  return (data ?? []) as { id: string; payload: unknown }[]
}

export function approveSubmission(
  id: string,
  community?: string,
  reviewedBy?: string,
  edited?: unknown,
  only?: readonly string[],
): Promise<SubmissionRow> {
  return categoryReads.run(new Map(), () => approveNow(id, community, reviewedBy, edited, only))
}

async function approveNow(
  id: string,
  community?: string,
  reviewedBy?: string,
  edited?: unknown,
  only?: readonly string[],
): Promise<SubmissionRow> {
  const supabase = getAdminClient()

  const { data: sub, error: subErr } = await supabase
    .from('submission')
    .select('*')
    .eq('id', id)
    .single()
  if (subErr || !sub) throw new Error(`Submission not found: ${subErr?.message ?? id}`)

  const submission = sub as SubmissionRow
  if (community && submission.community_id !== community) {
    throw new Error(`Submission not found: ${id}`)
  }
  if (submission.status !== 'pending') throw new ReviewEditError(ALREADY_DECIDED)

  // An edit goes on the listing as it is now, changing only its own fields
  // (editedFields.ts): another edit approved since stays approved. The
  // admin's Edit, a line-by-line approval and a part or section all start
  // from this.
  if (submission.target_type === 'listing' && submission.operation === 'update' && submission.target_id && Array.isArray((submission.payload as { editedFields?: unknown }).editedFields)) {
    const { data: row, error: rowErr } = await supabase.from('resource').select('*').eq('community_id', submission.community_id).eq('id', submission.target_id).single()
    if (rowErr || !row) throw new ReviewEditError('The listing this changes couldn’t be found.')
    const category = await categoryOf(submission.community_id, (row as ResourceRow).category)
    submission.payload = onListingNow(submission.payload as unknown as ResourceSubmission, row as ResourceRow, category?.detailFields ?? []) as unknown as Record<string, unknown>
  }

  let savedPayload: Record<string, unknown> | null = null
  // An eruv's, from Eruv status: Use this's rows, or the admin's Edit.
  if (submission.target_type === 'eruv' && submission.operation === 'update' && (only !== undefined || edited !== undefined)) {
    const sent = submission.payload as unknown as EruvSuggestion
    const eruv = (await listEruvimForAdmin(submission.community_id)).eruvim.find((e) => isEruv(e, sent.eruvId))
    if (!eruv) throw new ReviewEditError('The eruv this changes couldn’t be found.')
    const own = edited !== undefined ? eruvPageOwnFields(await listCategories(submission.community_id)) : []
    const next = eruvAsDecided(sent, eruv, { edited, only, own })
    if (!next.ok) throw new ReviewEditError(next.errors.join(' '))
    savedPayload = next.suggestion as unknown as Record<string, unknown>
    submission.payload = savedPayload
    only = undefined
    edited = undefined
  }
  if (only !== undefined) {
    if (submission.target_type !== 'listing' || submission.operation !== 'update' || !submission.target_id) {
      throw new ReviewEditError('Only an edit can be approved line by line.')
    }
    const { data: row, error: rowErr } = await supabase.from('resource').select('*').eq('community_id', submission.community_id).eq('id', submission.target_id).single()
    if (rowErr || !row) throw new ReviewEditError('The listing this changes couldn’t be found.')
    const sent = submission.payload as unknown as ResourceSubmission
    const category = await categoryOf(submission.community_id, sent.category)
    edited = keepOnly(sent, row as ResourceRow, only, category?.detailFields ?? [])
  }
  if (edited !== undefined) {
    if (submission.target_type !== 'listing' || submission.operation === 'delete') {
      throw new ReviewEditError('Only a new listing or an edit can be changed before approving.')
    }
    const sent = submission.payload as unknown as ResourceSubmission
    const category = await categoryOf(submission.community_id, sent.category)
    const next = withReviewEdits(sent, edited, category?.detailFields ?? [], reviewedBy ?? 'an admin', new Date().toISOString())
    if (!next) throw new ReviewEditError('Those changes couldn’t be read. Please try again.')
    const errors = validateSubmission(next, category)
    if (errors.length > 0) throw new ReviewEditError(errors.join(' '))
    if (next !== sent) {
      // Saved as the admin left it, before approval adds its own dates and
      // Google bookkeeping to the copy it applies.
      savedPayload = structuredClone(next) as unknown as Record<string, unknown>
      submission.payload = next as unknown as Record<string, unknown>
    }
  }

  // A shul's times read as one of the three parts (timesParts.ts): only
  // that part goes on the listing, and everything else stays as the
  // listing has it now. Approving the Shabbos times then never undoes
  // weekday times, a week's schedule or a new phone number approved since
  // they were read.
  const part = submission.target_type === 'listing' && submission.operation === 'update' && submission.target_id ? statedSource(submission.payload)?.part : undefined
  if (part) {
    const { data: row, error: rowErr } = await supabase.from('resource').select('name, address, phone, details').eq('community_id', submission.community_id).eq('id', submission.target_id).single()
    if (rowErr || !row) throw new ReviewEditError('The listing this changes couldn’t be found.')
    const sent = submission.payload as unknown as ResourceSubmission
    const now = row as Pick<ResourceRow, 'name' | 'address' | 'phone' | 'details'>
    const current = now.details ?? {}
    const times = new Set([part.field, schedulesKey(part.field)])
    // The listing's details as they are now, the finding's own keys among
    // them (none, gone): the approved details replace the listing's, so a
    // detail it gained since the read is kept (Oct 27).
    const listing = Object.fromEntries(Object.keys({ ...sent.details, ...current, ...Object.fromEntries([...times].map((k) => [k, null])) }).map((k) => [k, current[k] ?? null]))
    submission.payload = {
      ...sent,
      name: now.name,
      address: now.address ?? '',
      phone: now.phone ?? '',
      details: rebasePart(part, listing, sent.details ?? {}),
    } as unknown as Record<string, unknown>
  }

  // A mikvah's hours read as one section (hoursSections.ts), the same way:
  // using the women's hours never undoes men's hours approved since. A
  // page's phone and email are a section too (contactRead.ts), its phone
  // the listing's own, not a detail.
  const section = submission.target_type === 'listing' && submission.operation === 'update' && submission.target_id && !part ? statedSource(submission.payload)?.section : undefined
  if (section) {
    const { data: row, error: rowErr } = await supabase.from('resource').select('name, address, phone, details').eq('community_id', submission.community_id).eq('id', submission.target_id).single()
    if (rowErr || !row) throw new ReviewEditError('The listing this changes couldn’t be found.')
    const sent = submission.payload as unknown as ResourceSubmission
    const now = row as Pick<ResourceRow, 'name' | 'address' | 'phone' | 'details'>
    // And whatever the admin changed in Edit, which may be more of the box
    // than the page gave (the listing's whole contact box).
    const keys = [...new Set([...section.keys, ...((sent as { reviewEdit?: { fields?: string[] } }).reviewEdit?.fields ?? [])])]
    const own = (k: 'name' | 'address' | 'phone') => (keys.includes(k) ? (sent[k] ?? '') : (now[k] ?? ''))
    submission.payload = {
      ...sent,
      name: own('name'),
      address: own('address'),
      phone: own('phone'),
      details: rebaseSection({ ...section, keys }, now.details ?? {}, sent.details ?? {}),
    } as unknown as Record<string, unknown>
  }

  // A listing's slow work (Google, the address's map point) happens before
  // the claim, and writes nothing (Nov 21, the save survey): a function
  // stopped partway then leaves the change waiting, never "approved" with
  // nothing on the site and no way back to the queue.
  // An admin's own edit (Places' Update the listing) is filed under their
  // address and approved by them: what of an eruv's map shows and whether
  // its page is dated are theirs to set (withStatusSourceKept).
  const ownEdit = !!reviewedBy && submission.submitted_by?.email === reviewedBy
  const writeListing = submission.target_type === 'listing' ? await prepareListing(submission, ownEdit) : null
  const writeCategory = submission.target_type === 'category' ? await prepareCategory(submission) : null

  // Claimed before anything goes on the site: of two approvals at once (two
  // tabs, two admins, a retry after a slow save), only the one whose claim
  // finds it still waiting goes on; the other is told it was decided
  // (Nov 18). Put back to waiting if applying it fails, so it can be tried
  // again.
  const { data: claimed, error: claimErr } = await supabase
    .from('submission')
    .update({ status: 'approved', reviewed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()
  if (claimErr) throw new Error(`Failed to mark submission approved: ${claimErr.message}`)
  if (!claimed) throw new ReviewEditError(ALREADY_DECIDED)

  let affectedResourceId: string | null = null
  let newItems: { fieldKey: string; item: string }[] = []
  let changes: ChangePart[] | undefined
  try {
    if (writeListing) {
      ;({ id: affectedResourceId, newItems, changes } = await writeListing())
    } else if (writeCategory) {
      await writeCategory()
    } else if (submission.target_type === 'eruv' && submission.operation === 'update') {
      await applyEruv(submission)
    } else if (submission.target_type === 'eruv' && submission.operation === 'create') {
      await applyNewEruv(submission)
    } else {
      // tag handled in a later phase.
      throw new Error(`Unsupported submission target_type: ${submission.target_type}`)
    }
  } catch (err) {
    const { error: backErr } = await supabase.from('submission').update({ status: 'pending', reviewed_at: null }).eq('id', id)
    // Left "approved" with nothing applied: it's out of the queue, so say so.
    if (backErr) reportServerError(`[submissions] ${id} couldn’t be applied, nor put back to waiting: it shows as approved with nothing on the site`, backErr.message)
    throw err
  }

  // The activity log beside it: best-effort (recordActivity never throws),
  // and the listing it describes is already on.
  const [{ data, error }] = await Promise.all([
    supabase
      .from('submission')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        ...(reviewedBy ? { reviewed_by: reviewedBy } : {}),
        ...(savedPayload ? { payload: savedPayload } : {}),
        // A `create` arrives with no target_id — there was nothing to point at
        // yet. Recording it now makes the submission point at the listing it
        // produced, which is what lets the caller sync that listing against
        // Google right away instead of leaving it for the nightly run. The
        // moderation card branches on `operation`, so a create still renders as
        // proposed details rather than turning into a diff.
        ...(submission.target_id ? {} : affectedResourceId ? { target_id: affectedResourceId } : {}),
      })
      .eq('id', id)
      .select('*')
      .single(),
    submission.target_type === 'listing' ? recordActivity(activityForApproval(submission, affectedResourceId, newItems, changes)) : null,
  ])
  // The change is on the site by now: a failure here loses only the
  // record's who and what (Nov 21, the save survey). Failing the approval
  // would tell the admin it didn't happen, and their Add again would put
  // the listing on twice.
  if (error) {
    reportServerError(`[submissions] ${id} is on the site, but its record couldn’t be finished`, error.message)
    return {
      ...submission,
      status: 'approved',
      reviewed_at: new Date().toISOString(),
      reviewed_by: reviewedBy ?? submission.reviewed_by,
      ...(savedPayload ? { payload: savedPayload } : {}),
      target_id: submission.target_id ?? affectedResourceId,
    }
  }
  return data as SubmissionRow
}

/** An admin's own change, filed and approved at once (Places' Add, Edit
 *  and Archive). If approving fails, what was filed is taken back out
 *  while it still waits, so a failed Add never sits in the queue as a
 *  suggestion, one more for each try (Nov 21, the save survey). */
export async function approveOwn(filed: Pick<SubmissionRow, 'id'>, community: string, reviewedBy: string | undefined, edited?: unknown): Promise<SubmissionRow> {
  try {
    return await approveSubmission(filed.id, community, reviewedBy, edited)
  } catch (err) {
    const { error } = await getAdminClient().from('submission').delete().eq('id', filed.id).eq('community_id', community).eq('status', 'pending')
    if (error) reportServerError(`[submissions] an admin’s own change (${filed.id}) failed and stays in the queue`, error.message)
    throw err
  }
}

/** One part of an edit decided on its own (reviewParts.ts). `whole`: it's
 *  the edit's last part, so the caller decides the edit as before. Else
 *  approving puts the part on the listing as an approved copy of the edit
 *  (history and the activity log keep what went on), as the admin fixed it
 *  in Edit when `edited` is given, and leaving takes it
 *  out of the edit; either way the edit stays waiting with what's left. */
export async function decidePart(
  id: string,
  community: string,
  partId: string,
  decision: 'approved' | 'rejected',
  reviewedBy?: string,
  edited?: unknown,
): Promise<{ whole: true } | { whole: false; submission: SubmissionRow }> {
  const supabase = getAdminClient()
  const { data: sub } = await supabase.from('submission').select('*').eq('id', id).eq('community_id', community).maybeSingle()
  const submission = sub as SubmissionRow | null
  if (!submission || submission.status !== 'pending') throw new ReviewEditError(ALREADY_DECIDED)
  if (submission.target_type !== 'listing' || submission.operation !== 'update' || !submission.target_id) throw new ReviewEditError('Only an edit is decided a part at a time.')
  const { data: row } = await supabase.from('resource').select('*').eq('community_id', community).eq('id', submission.target_id).maybeSingle()
  if (!row) throw new ReviewEditError('The listing this changes couldn’t be found.')
  const listing = row as ResourceRow
  const category = await categoryOf(community, listing.category)
  const fields = category?.detailFields ?? []
  const payload = submission.payload as unknown as ResourceSubmission
  const sent = onListingNow(payload, listing, fields)
  const parts = reviewParts(listing, sent, category ?? fields)
  const part = parts.find((p) => p.id === partId)
  if (!part) throw new ReviewEditError('That part has already been decided.')
  if (parts.length === 1) return { whole: true }

  let next: ResourceSubmission & { someApproved?: boolean }
  if (decision === 'approved') {
    const rest: Record<string, unknown> = { ...submission }
    delete rest.id
    delete rest.case_number
    const { data: copy, error } = await supabase
      .from('submission')
      .insert({ ...rest, payload: approvingPart(sent, listing, part, fields), status: 'pending', reviewed_at: null })
      .select('id')
      .single()
    if (error || !copy) throw new Error(`Failed to approve a part: ${error?.message}`)
    // A copy that fails is taken back out while it waits, and a failure to
    // do that is said (Nov 21, the save survey): it would sit in the queue
    // as a second copy of the edit.
    await approveOwn(copy as Pick<SubmissionRow, 'id'>, community, reviewedBy, edited)
    // What's approved now matches the listing, so it no longer shows.
    next = { ...payload, someApproved: true }
  } else {
    next = leavingPart(payload, listing, part, fields)
  }
  const { data, error } = await supabase.from('submission').update({ payload: next }).eq('id', id).select('*').single()
  if (error && decision === 'approved') {
    // The part is on the listing, and the edit no longer shows it (it
    // matches the listing now). Only the "some approved" mark is lost, so
    // the approval stands rather than reading as a failure.
    reportServerError(`[submissions] a part of ${id} is on the listing, but the edit's own record couldn’t be updated`, error.message)
    return { whole: false, submission: { ...submission, payload: next as unknown as Record<string, unknown> } }
  }
  if (error) throw new Error(`Failed to keep the rest of the change: ${error.message}`)
  return { whole: false, submission: data as SubmissionRow }
}

/** An approved eruv suggestion: its four rows, as suggested, on the eruv,
 *  and the page's own fields it names. Its name, status page and map, and
 *  any own field it doesn't name, are untouched. */
async function applyEruv(submission: SubmissionRow): Promise<void> {
  const s = submission.payload as Partial<EruvSuggestion>
  const id = s.eruvId ?? ''
  const eruv = (await listEruvimForAdmin(submission.community_id)).eruvim.find((e) => isEruv(e, id))
  if (!eruv) throw new Error(`Eruv not found: ${id}`)
  const details = s.details ? { ...(eruv.details ?? {}) } : null
  for (const [k, v] of Object.entries(s.details ?? {})) {
    if (v === null) delete details![k]
    else details![k] = v
  }
  await updateEruv(
    submission.community_id,
    id,
    { covers: s.covers ?? null, website: s.website ?? null, hotline: s.hotline ?? null, alertsUrl: s.alertsUrl ?? null, ...(details && { details }) },
    { statusUrl: eruv.statusUrl, lineUrl: eruv.lineUrl },
  )
}

/** An approved new eruv: added, with what was suggested for it, its status
 *  read from where they said it's posted. Reading it is the approve
 *  route's (eruvReadNow.ts), once this is saved. */
async function applyNewEruv(submission: SubmissionRow): Promise<void> {
  const s = submission.payload as Partial<EruvSuggestion>
  const name = s.name?.trim() ?? ''
  const id = s.eruvId ?? ''
  if (!name || !id) throw new ReviewEditError('This suggestion has no name.')
  if (!(await addEruv(submission.community_id, id, { name }))) throw new ReviewEditError(`There’s already an eruv called ${name}.`)
  const details = Object.fromEntries(Object.entries(s.details ?? {}).filter(([, v]) => v !== null))
  const status = s.statusAt ? (sourceKind(s.statusAt) === 'email' ? { statusEmail: s.statusAt } : { statusUrl: s.statusAt }) : {}
  // Added, then filled in, as Places' Add a place does (updateEruv leaves
  // out columns a later migration adds). Not filled in, it isn't added:
  // approving it again would find it already there.
  await updateEruv(
    submission.community_id,
    id,
    {
      covers: s.covers ?? null,
      website: s.website ?? null,
      hotline: s.hotline ?? null,
      alertsUrl: s.alertsUrl ?? null,
      ...(Object.keys(details).length > 0 && { details }),
      ...status,
      ...(s.map && { lineUrl: s.map }),
    },
    { statusUrl: null, lineUrl: null },
  ).catch(async (err) => {
    // The suggestion's own error is the one to show; a failed removal only
    // leaves the bare eruv, which the admin can see and remove.
    try {
      await removeEruv(submission.community_id, id)
    } catch (backErr) {
      reportServerError(`[submissions] a new eruv (${id}) stays bare: filling it in failed, and so did taking it back out`, backErr)
    }
    throw err
  })
}

const APPROVAL_KIND = { create: 'listing_added', update: 'listing_edited', delete: 'listing_removed' } as const

/** The activity-log rows an approved listing submission produces: one for the
 *  listing, plus one per grocery item it newly added (so "Challah added at
 *  Trader Joe's" can appear on its own later). Credited to the email the
 *  submitter gave, if any. Recorded after the approval is saved, so a failed
 *  approval never leaves a history of something that didn't happen. */
export function activityForApproval(
  submission: SubmissionRow,
  resourceId: string | null,
  newItems: { fieldKey: string; item: string }[],
  changes?: ChangePart[],
): ActivityInput[] {
  const base = {
    community: submission.community_id,
    resourceId,
    source: sourceOfSubmission(submission.submitted_by),
    actorEmail: normalizeEmail(submission.submitted_by?.email),
    submissionId: submission.id,
  }
  return [
    { ...base, kind: APPROVAL_KIND[submission.operation], ...(changes?.length && submission.operation !== 'delete' ? { changes } : {}) },
    ...newItems.map((i) => ({ ...base, kind: 'item_added' as const, fieldKey: i.fieldKey, item: i.item })),
  ]
}

// `community`, when given, must match — same cross-community guard as
// approveSubmission, and for the same reason (a plain UUID id, not a
// composite key). `reviewedBy` — see approveSubmission's own comment.
// `reason` is kept for History when the database has the column (migration
// 089); without it the rejection goes through without one.
export async function rejectSubmission(id: string, community?: string, reviewedBy?: string, reason?: string): Promise<SubmissionRow> {
  const reject = (withReason: boolean) => {
    let query = getAdminClient()
      .from('submission')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        ...(reviewedBy ? { reviewed_by: reviewedBy } : {}),
        ...(withReason ? { review_reason: reason } : {}),
      })
      .eq('id', id)
      // Only one still waiting: rejecting one approved meanwhile would say
      // "rejected" while the change stays live (Nov 18).
      .eq('status', 'pending')
    if (community) query = query.eq('community_id', community)
    return query.select('*').maybeSingle()
  }
  let { data, error } = await reject(Boolean(reason))
  if (error && reason && /review_reason/.test(error.message)) ({ data, error } = await reject(false))
  if (error) throw new Error(`Failed to reject submission: ${error.message}`)
  if (!data) throw new ReviewEditError(ALREADY_DECIDED)
  await keepReportedItems(data as SubmissionRow)
  return data as SubmissionRow
}

/** Rejecting an edit that took off an item someone said was gone ("Not
 *  anymore") keeps the item, so its warning goes. Best-effort: a failure
 *  here leaves the warning up, never fails the rejection. */
async function keepReportedItems(submission: SubmissionRow): Promise<void> {
  if (submission.target_type !== 'listing' || submission.operation !== 'update' || !submission.target_id) return
  try {
    const { data: row } = await getAdminClient()
      .from('resource')
      .select('id, category, details')
      .eq('community_id', submission.community_id)
      .eq('id', submission.target_id)
      .maybeSingle<{ id: string; category: string; details: Record<string, unknown> | null }>()
    const before = row?.details ?? null
    if (!row || !before?.itemGone) return
    const category = await categoryOf(submission.community_id, row.category)
    const keys = itemFieldKeys(category?.detailFields ?? [])
    const proposed = (submission.payload as { details?: Record<string, unknown> } | null)?.details ?? null
    for (const { fieldKey, item } of goneItemsKept(before, proposed, keys)) {
      const { error } = await getAdminClient().rpc('clear_item_gone', { p_id: row.id, p_field: fieldKey, p_label: item })
      if (error) throw new Error(error.message)
    }
    // The admin route that called this revalidates the public content.
  } catch (err) {
    console.error('[submissions] could not clear a reported-gone item:', err)
  }
}

// ── Google-sync field ownership, decided once at approval time ─────────────
//
// Whether the recurring Google sync (src/app/api/cron/sync-hours) is allowed
// to keep refreshing name/hours/phone/website going forward. The rule: a
// field is Google's if the value being approved matches what Google actually
// has — checked, per field, against the free autofill snapshot the form
// already captured when picking an address ran (see useListingDraft's
// `googleAutofill`), and only falling back to a live Google Places lookup
// for a NEW or CHANGED field autofill never touched. An edit's UNCHANGED
// fields are never re-decided at all — they simply keep whatever ownership
// they already had, and cost nothing to preserve.
const CHECKABLE_FIELDS: OwnableSyncField[] = OWNABLE_SYNC_FIELDS.filter((f) => f !== 'address')

// Recursively sorts object keys before stringifying, so two structurally
// identical values compare equal regardless of what order their keys happen
// to be in — which otherwise isn't guaranteed to survive a round trip.
// Concretely: `hours` is the one OWNABLE_SYNC_FIELDS value that's an object
// rather than a string, and Postgres's jsonb storage does NOT preserve key
// order (it canonicalizes on write). A submission's `details.hours` is built
// client-side in DAY_KEYS' chronological order, but by the time
// approveSubmission re-reads it back out of the `submission` table, jsonb
// has already reordered its keys alphabetically — while `googleAutofill`'s
// per-field snapshot (a pre-stringified JSON *string*, not jsonb) survives
// that same round trip untouched. A plain JSON.stringify comparison between
// the two would then see two different strings for the exact same hours,
// and wrongly conclude the submitter's value "differs from Google's" —
// silently denying sync ownership for something that was never actually
// hand-edited. This is exactly what happened to a real listing (Cheezy
// Vegan Cafe): its hours matched Google's at approval time, but still
// landed as "hand-edited" in the Sync Coverage report.
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value as Record<string, unknown>).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`).join(',')}}`
}

function normalizeForCompare(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return stableStringify(value)
  const str = String(value).trim()
  // A string holding JSON-encoded structured data — e.g. googleAutofill's
  // `hours` snapshot, captured as JSON.stringify'd text specifically so it
  // survives in a jsonb column as an opaque string rather than another
  // object subject to the same reordering. Parse-then-stably-restringify it
  // too, so it's compared on equal footing with an object-shaped `hours`
  // value from the other side (see stableStringify's comment above).
  if (str.startsWith('{') || str.startsWith('[')) {
    try {
      return stableStringify(JSON.parse(str))
    } catch {
      // Not actually JSON — an ordinary string that happens to start with
      // '{' or '['. Fall through and compare it as plain text.
    }
  }
  return str
}

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (typeof value === 'object') return Object.keys(value as object).length === 0
  return false
}

// Best-effort wrapper — a category/Google lookup failing here shouldn't block
// an approval, same posture as growTagVocabulary's own catch below. Falls
// back to leaving provenance exactly as it was (existing's own googleFields,
// or none for a brand-new listing) rather than guessing.
async function resolveGoogleFields(
  community: string,
  payload: ResourceSubmission,
  existing: ResourceRow | null,
): Promise<string[] | undefined> {
  try {
    return await computeGoogleFields(community, payload, existing)
  } catch (err) {
    console.error('[submissions] resolveGoogleFields failed:', err)
    return Array.isArray(existing?.details?.googleFields) ? (existing.details.googleFields as string[]) : []
  }
}

async function computeGoogleFields(
  community: string,
  payload: ResourceSubmission,
  existing: ResourceRow | null,
): Promise<string[] | undefined> {
  const category = await categoryOf(community, payload.category)
  // Eligibility depends on hasAddress, which only the fetched category
  // knows — can't check this before the lookup above. A category that
  // fails to resolve at all is treated as ineligible too (nothing to
  // resolve against).
  if (!category || !isCategorySyncEligible(category)) return undefined
  const hoursKey = category.detailFields.find((f) => f.type === 'hours')?.key
  const websiteKey = category.detailFields.find(
    (f) => f.type === 'url' && f.label.trim().toLowerCase() === 'website',
  )?.key

  const currentOf = (field: OwnableSyncField): unknown => {
    if (field === 'name') return payload.name
    if (field === 'phone') return payload.phone
    if (field === 'hours') return hoursKey ? payload.details?.[hoursKey] : undefined
    if (field === 'description') return payload.details?.googleDescription
    return websiteKey ? payload.details?.[websiteKey] : undefined
  }
  const priorOf = (field: OwnableSyncField): unknown => {
    if (!existing) return undefined
    if (field === 'name') return existing.name
    if (field === 'phone') return existing.phone
    if (field === 'hours') return hoursKey ? existing.details?.[hoursKey] : undefined
    if (field === 'description') return existing.details?.googleDescription
    return websiteKey ? existing.details?.[websiteKey] : undefined
  }
  const priorOwned = new Set<OwnableSyncField>(
    Array.isArray(existing?.details?.googleFields) ? (existing.details.googleFields as OwnableSyncField[]) : [],
  )
  // Absent keys mean autofill never ran for that field this session (address
  // typed by hand, or Google's autocomplete had nothing for it).
  const autofill = (payload.details?.googleAutofill ?? {}) as Partial<Record<OwnableSyncField, string>>

  const result = new Set<OwnableSyncField>(priorOwned)
  // Only fields that are new (create) or actually changed (edit) get
  // (re-)decided — everything else keeps its prior membership untouched.
  const toDecide = CHECKABLE_FIELDS.filter(
    (f) => !existing || normalizeForCompare(currentOf(f)) !== normalizeForCompare(priorOf(f)),
  )

  const needsLiveCheck: OwnableSyncField[] = []
  for (const field of toDecide) {
    const current = currentOf(field)
    if (isEmptyValue(current)) {
      // A new listing's blank has nothing to protect, so Google may fill it.
      // An edit that clears one is someone saying it's wrong: it stays blank
      // rather than coming back next morning (GoogleBlank7, the user, Nov 1).
      if (existing) result.delete(field)
      else result.add(field)
      continue
    }
    const autofilledValue = autofill[field]
    if (autofilledValue !== undefined) {
      if (normalizeForCompare(current) === normalizeForCompare(autofilledValue)) result.add(field)
      else result.delete(field)
      continue
    }
    needsLiveCheck.push(field)
  }

  // The one case that costs a live Google API call: a new/changed field with
  // no autofill snapshot to compare against. Everything else above was free.
  if (needsLiveCheck.length > 0) {
    const placeId = payload.details?.placeId
    const sync = typeof placeId === 'string' && placeId ? await fetchPlaceSync(placeId) : null
    for (const field of needsLiveCheck) {
      const googleValue = sync ? sync[field] : null
      if (googleValue != null && normalizeForCompare(currentOf(field)) === normalizeForCompare(googleValue)) {
        result.add(field)
      } else {
        // Genuinely differs, or Google couldn't be reached to verify —
        // either way, don't risk claiming ownership we can't back up.
        result.delete(field)
      }
    }
  }

  return OWNABLE_SYNC_FIELDS.filter((f) => result.has(f))
}

// A new place from Keystone-K's or Mekor Habracha's list is filed with the
// place Google found for it, so approving it fills the listing from Google
// at once (the user, Nov 2). One filed before the lists kept it (Nov 3) has
// none: it's asked for here, once, on the same terms (keystoneRun's
// askGoogleIfOpen): only when Google's name for it is the list's.
export async function withListsPlaceId(payload: ResourceSubmission, by: { name?: string } | null): Promise<Record<string, unknown>> {
  const details = payload.details ?? {}
  if (details.placeId || details.verifiedPlaceId) return details
  if (by?.name !== KEYSTONE_WATCH_NAME && by?.name !== MEKOR_WATCH_NAME) return details
  if (!canAskGoogle()) return details
  const g = await findPlaceStatus(payload.name, payload.address ?? '')
  return g?.name && namesOverlap(g.name, payload.name) ? { ...details, placeId: g.placeId } : details
}

// A placeId only earns sync eligibility if it actually corresponds to the
// business being listed, not just whatever address was picked. Picking a
// venue and then renaming the listing (a concession stand inside a stadium,
// a mikvah housed in a shul) is common and genuinely useful for Directions —
// verifiedPlaceId still gets it there — but the recurring sync must never
// compare this listing's fields against a different business's Google data,
// and must never let that business's businessStatus (which the sync always
// trusts unconditionally, no ownership gate) mark THIS listing closed.
// Checked once, here, before resolveGoogleFields ever sees the placeId — a
// mismatch means the live-check fallback there won't fire for this listing
// either, which is correct: there's nothing of this business's to verify
// against a different one's Google data.
function withResolvedPlaceId(details: Record<string, unknown>, payload: ResourceSubmission): Record<string, unknown> {
  const placeId = details.placeId
  if (typeof placeId !== 'string' || !placeId) return details
  const autofill = details.googleAutofill as Partial<Record<OwnableSyncField, string>> | undefined
  const pickedName = autofill?.name
  if (!pickedName || namesOverlap(pickedName, payload.name)) return details
  const next: Record<string, unknown> = { ...details, verifiedPlaceId: placeId }
  delete next.placeId
  // The status the form read off that place is the other business's too. An
  // edit then keeps the listing's stored one (withPreservedInternals).
  delete next.businessStatus
  return next
}

/**
 * Keys in `details` that belong to the sync and the admin console, never to a
 * submitter — and which therefore have to survive an edit.
 *
 * An edit's payload is built from the category's configured `detailFields`
 * only (see useListingDraft's `details` initializer), so none of these are in it,
 * and applying an update REPLACES `details` wholesale. Every approved edit was
 * therefore wiping the listing's sync state: when it last synced, what Google
 * said about it, the transition history — and an admin's business-status
 * override, silently undoing a correction someone had deliberately made.
 *
 * `placeId`, `geo` and `googleAutofill` are absent on purpose: the form and
 * listingColumnsWithGeo carry those explicitly, and an edit is allowed to
 * change them. `googleFields` too — resolveGoogleFields recomputes it.
 */
// Shared with the moderation card's diff, which hides the same keys — see
// lib/syncFields.ts for why the two lists were merged.
const SUBMITTER_CANNOT_TOUCH = SYNC_INTERNAL_FIELDS

function withPreservedInternals(
  details: Record<string, unknown>,
  existing: ResourceRow | null,
): Record<string, unknown> {
  const before = (existing?.details as Record<string, unknown> | undefined) ?? {}
  const next = { ...details }
  for (const key of SUBMITTER_CANNOT_TOUCH) {
    // `in`, not a truthiness check: an edit that legitimately supplies one of
    // these must still win. Only two can arrive that way — businessStatus
    // with a newly picked place, and a configured googleDescription — since
    // the submissions route strips the rest (syncFields' submitterDetails).
    if (!(key in next) && key in before) next[key] = before[key]
  }
  return next
}

/** Where an eruv's status is read from is never an edit's to change: a
 *  visitor sees only that it comes by email, not the address, and says
 *  only Up or Down (board G2, Nov 30). Kept from the listing as it is. By
 *  the stored value's shape, with no category read that could fail the
 *  approval: no other field's value is an object with a `page` or `email`. */
function withStatusSourceKept(details: Record<string, unknown>, existing: ResourceRow, sentAt: string, ownEdit: boolean): Record<string, unknown> {
  const before = (existing.details as Record<string, unknown> | null) ?? {}
  const next = { ...details }
  for (const [k, v] of Object.entries(before)) {
    const was = readEruvStatus(v)
    // An edit that doesn't carry the field leaves it as it is.
    if ((was?.page || was?.email || isMapLineShaped(v)) && !(k in next)) {
      next[k] = v
      continue
    }
    // An admin's own: where it's read from is the source line's to change
    // (its Change reads the new page at once); the rest is the edit's.
    if (was?.page || was?.email) next[k] = ownEdit ? adminEruvStatus(v, next[k]) : keepStatusSource(v, next[k])
    // A map field (board G3), by its shape too: an object with a `url` and
    // nothing a map field doesn't have.
    else if (isMapLineShaped(v)) next[k] = ownEdit ? adminMapLine(v, next[k]) : keepMapSource(v, next[k], sentAt)
  }
  return next
}

/**
 * Drops `googleSyncedAt` when an edit points the listing at a DIFFERENT Google
 * place — someone correcting a bad match.
 *
 * Saying "last synced at 3am" is only meaningful about the place that was
 * synced. Once the match changes, everything the old sync wrote — hours,
 * phone, business status — describes a different business, and the timestamp
 * is claiming a freshness the row no longer has.
 *
 * It also makes one condition do all the work downstream: the post-approval
 * sync just asks whether `googleSyncedAt` is missing. That's true for a new
 * listing, for a corrected match, and for anything whose first sync failed —
 * which is every case that needs syncing now rather than tonight, and none of
 * the ones that don't. An edit to a note or a tag leaves the timestamp alone
 * and spends no Google call.
 */
function withClearedSyncOnNewPlaceId(
  details: Record<string, unknown>,
  existing: ResourceRow | null,
): Record<string, unknown> {
  const before = (existing?.details as Record<string, unknown> | undefined)?.placeId
  if (!details.placeId || details.placeId === before) return details
  const next = { ...details }
  delete next.googleSyncedAt
  delete next.lastSyncError
  delete next.lastSyncFailedAt
  return next
}

// Swaps the submission's transient `googleAutofill` hint (only ever useful
// for the resolveGoogleFields decision above, not worth keeping on the live
// listing forever) for the resolved `googleFields` list. `googleFields`
// undefined means the category isn't sync-eligible — details pass through
// unchanged, exactly as before this existed.
function withResolvedGoogleFields(
  details: Record<string, unknown>,
  googleFields: string[] | undefined,
): Record<string, unknown> {
  if (googleFields === undefined) return details
  const next: Record<string, unknown> = { ...details, googleFields }
  delete next.googleAutofill
  return next
}

/** Returns the id of the listing the approval affected, so the caller can act
 *  on it — a `create` submission has no target_id until now, which left the
 *  newly published listing unreachable to anything downstream. */
/**
 * Approval is a moderator vouching for a listing, so it counts as a
 * confirmation — the same `confirmedAt` a visitor's "Mark as current" sets,
 * which is what the "Confirmed 3 days ago" line under a listing reads.
 * Without this an approved edit left the old stamp in place (or none), so a
 * listing someone had just reviewed still said "Confirmed 8 months ago".
 * Applied to a create and an edit only: an approved removal archives the
 * listing and says nothing about its details being current.
 */
function withConfirmedNow(details: Record<string, unknown>, now: string, named?: string, community?: boolean): Record<string, unknown> {
  // An outside source by name (submissionSource's `named`) dates it
  // "Confirmed by Keystone-K, Oct 12" ("Checked with Google"); a person's
  // edit, "Confirmed by community, Oct 12" (isCommunityEdit). Always set or
  // cleared here, so an older source or person never outlives the date
  // they gave.
  const next: Record<string, unknown> = { ...details, confirmedAt: now }
  delete next.confirmedFrom
  delete next.confirmedBy
  if (named) next.confirmedFrom = { from: named, at: now }
  else if (community) next.confirmedBy = { by: 'edit', at: now }
  return next
}

/** Dates the grocery items this approval newly adds (details.itemSeen) and
 *  returns which ones they were. A dish's menu date (itemMenu) stays with
 *  the dish, and goes when it's taken off. Everything else on the listing keeps its
 *  date: approving a new phone number says nothing about the challah.
 *
 *  `menu`: the dishes were read off the place's menu in the "+ Add" box
 *  (the submission's server-set source, never the browser's word). Those
 *  added are dated "on its menu" instead of "seen", and a menu link becomes
 *  the listing's "Full menu", as the Main dishes tab's approval does. */
async function withItemDates(
  community: string,
  details: Record<string, unknown>,
  categoryId: string,
  existing: Record<string, unknown> | null,
  now: string,
  menu: { url: string | null } | null = null,
): Promise<{ details: Record<string, unknown>; newItems: { fieldKey: string; item: string }[] }> {
  // Best-effort like the rest of the approval's extras: a category that can't
  // be read just means no item dates this time, never a failed approval.
  let fields: ReadonlyArray<{ key: string; type: string }> = []
  let menuLinks = false
  try {
    const category = await categoryOf(community, categoryId)
    fields = category?.detailFields ?? []
    menuLinks = keepsMenuLink(category)
  } catch (err) {
    console.error('[submissions] could not read category for item dates:', err)
  }
  const keys = itemFieldKeys(fields)
  const next = { ...details }
  delete next.itemSeen
  delete next.itemGone
  delete next.itemMenu
  // The menu's link: the one the edit suggests, shown in the queue as
  // "Menu link" (menuLink.ts), where the category keeps one; '' takes it
  // off. An edit that doesn't carry one keeps the listing's. Below, a menu
  // the dishes were just read from wins over both.
  const sentMenu = menuLinks ? readMenuLink(details[MENU_LINK_KEY]) : undefined
  delete next[MENU_LINK_KEY]
  if (sentMenu) next[MENU_LINK_KEY] = sentMenu
  else if (sentMenu === undefined && existing?.[MENU_LINK_KEY] !== undefined) next[MENU_LINK_KEY] = existing[MENU_LINK_KEY]
  // A mikvah section's own "Still right?" date (confirm_section, Oct 6) is
  // the visitors', like an item's: never an edit's, which the queue doesn't
  // show.
  delete next.sectionConfirmed
  if (existing?.sectionConfirmed !== undefined) next.sectionConfirmed = existing.sectionConfirmed
  // And which check gave each its date (sourceConfirm.ts): the check's.
  delete next.sectionFrom
  if (existing?.sectionFrom !== undefined) next.sectionFrom = existing.sectionFrom
  if (keys.length === 0) {
    if (existing?.itemSeen !== undefined) next.itemSeen = existing.itemSeen
    if (existing?.itemGone !== undefined) next.itemGone = existing.itemGone
    if (existing?.itemMenu !== undefined) next.itemMenu = existing.itemMenu
    return { details: next, newItems: [] }
  }
  const newItems = addedItems(existing, details, keys)
  const seen = nextItemSeen(existing?.itemSeen, details, keys, menu ? [] : newItems, now)
  if (Object.keys(seen).length > 0) next.itemSeen = seen
  const gone = nextItemGone(existing?.itemGone, details, keys)
  if (Object.keys(gone).length > 0) next.itemGone = gone
  // A dish's "on its menu" date stays while the dish does, as "gone" does.
  const onMenu = nextItemSeen(existing?.itemMenu, details, keys, menu ? newItems : [], now)
  if (Object.keys(onMenu).length > 0) next.itemMenu = onMenu
  if (menu?.url) next.menuUrl = menu.url
  return { details: next, newItems }
}

/** The menu a submission's dishes were read off, from its server-set source
 *  (the "+ Add" box's send route), in a checked shape. */
function menuOf(payload: unknown): { url: string | null } | null {
  const menu = (payload as { source?: { menu?: unknown } } | null)?.source?.menu
  if (!menu || typeof menu !== 'object') return null
  const url = (menu as Record<string, unknown>).url
  if (url === null) return { url: null }
  return typeof url === 'string' && /^https?:\/\/\S+$/i.test(url) ? { url } : null
}

type AppliedListing = { id: string | null; newItems: { fieldKey: string; item: string }[]; changes?: ChangePart[] }

/** A listing submission made ready to go on: every read and outside call
 *  (Google, geocoding) done, nothing written. The function it returns makes
 *  the writes, once the approval has claimed the submission. */
async function prepareListing(submission: SubmissionRow, ownEdit = false): Promise<() => Promise<AppliedListing>> {
  const supabase = getAdminClient()
  const now = new Date().toISOString()
  const named = submissionSource(submission).named
  const community = isCommunityEdit(submission)

  if (submission.operation === 'create') {
    const payload = submission.payload as unknown as ResourceSubmission
    payload.details = await withListsPlaceId(payload, submission.submitted_by)
    payload.details = withResolvedPlaceId(payload.details, payload)
    const googleFields = await resolveGoogleFields(submission.community_id, payload, null)
    payload.details = withResolvedGoogleFields(payload.details, googleFields)
    payload.details = withConfirmedNow(payload.details, now, named, community)
    const dated = await withItemDates(submission.community_id, payload.details, payload.category, null, now)
    payload.details = dated.details
    const columns = await listingColumnsWithGeo(payload)
    return async () => {
      const { data: created, error } = await supabase
        .from('resource')
        .insert({
          ...columns,
          community_id: submission.community_id,
          status: 'approved',
          submitted_by: submission.submitted_by,
          reviewed_at: now,
        })
        .select('id')
        .single()
      if (error) throw new Error(`Failed to create listing: ${error.message}`)
      const id = (created as { id: string } | null)?.id ?? null
      // Side by side: both best-effort, neither reads what the other writes.
      const [, changes] = await Promise.all([
        growTagVocabulary(submission.community_id, payload),
        saidForVisitors(submission.community_id, payload, (category) =>
          newListingFacts({ id: id ?? '', category: payload.category, name: payload.name, anchorId: payload.anchorId, address: payload.address ?? '', distance: 0, phone: payload.phone ?? undefined, ...payload.details }, category),
        ),
      ])
      return { id, newItems: dated.newItems, changes }
    }
  }

  if (submission.operation === 'update') {
    if (!submission.target_id) throw new Error('Update submission missing target_id.')
    const target = submission.target_id
    const payload = submission.payload as unknown as ResourceSubmission
    // The listing as it is: the edit keeps its own keys (Google's fields,
    // item dates, confirmations) from it. A failed read used to go on as
    // if there were none, and the update wiped them (Nov 21, the save
    // survey).
    const { data: existingData, error: readErr } = await supabase
      .from('resource')
      .select('*')
      .eq('community_id', submission.community_id)
      .eq('id', target)
      .maybeSingle()
    if (readErr) throw new Error(`Couldn’t read the listing: ${readErr.message}`)
    if (!existingData) throw new ReviewEditError('The listing this changes couldn’t be found.')
    payload.details = withResolvedPlaceId(payload.details, payload)
    const googleFields = await resolveGoogleFields(
      submission.community_id,
      payload,
      existingData as ResourceRow | null,
    )
    payload.details = withResolvedGoogleFields(payload.details, googleFields)
    payload.details = withPreservedInternals(payload.details, existingData as ResourceRow | null)
    payload.details = withStatusSourceKept(payload.details, existingData as ResourceRow, submission.created_at, ownEdit)
    payload.details = withClearedSyncOnNewPlaceId(payload.details, existingData as ResourceRow | null)
    payload.details = withConfirmedNow(payload.details, now, named, community)
    const dated = await withItemDates(
      submission.community_id,
      payload.details,
      payload.category,
      ((existingData as ResourceRow | null)?.details as Record<string, unknown> | undefined) ?? null,
      now,
      menuOf(submission.payload),
    )
    // After the item dates, which keep the listing's box dates as they were.
    // Not when the admin fixed it first: what goes on is theirs, not the
    // source's.
    const fixed = !!(payload as { reviewEdit?: { fields?: string[] } }).reviewEdit?.fields?.length
    payload.details = fixed ? dated.details : withSourceBoxDated(dated.details, submissionSource(submission), now)
    const { details: nextDetails, ...columns } = await listingColumnsWithGeo(payload)
    return async () => {
      // Only the details that differ from the listing as read just now
      // (listingPatch.ts): it's a writer of the listing's own keys too (its
      // date, item dates, Google's fields), which migration 112 lets
      // through no other way.
      try {
        const written = await patchListing(submission.community_id, target, ((existingData as ResourceRow).details as Record<string, unknown> | null) ?? {}, nextDetails, {
          columns: { ...columns, reviewed_at: now },
        })
        if (!written) throw new ReviewEditError('The listing this changes couldn’t be found.')
      } catch (e) {
        if (e instanceof ReviewEditError) throw e
        throw new Error(`Failed to update listing: ${(e as Error).message}`)
      }
      const existing = existingData ? normalizeRow(existingData as ResourceRow) : null
      const [, changes] = await Promise.all([
        growTagVocabulary(submission.community_id, payload),
        saidForVisitors(submission.community_id, payload, (category) => visitorChanges(existing, payload, category.detailFields)),
      ])
      return { id: target, newItems: dated.newItems, changes }
    }
  }

  if (submission.operation === 'delete') {
    if (!submission.target_id) throw new Error('Delete submission missing target_id.')
    const target = submission.target_id
    return async () => {
      // Soft delete: archived rows never show publicly but can be restored.
      const { error } = await supabase
        .from('resource')
        .update({ status: 'archived', reviewed_at: now })
        .eq('community_id', submission.community_id)
        .eq('id', target)
      if (error) throw new Error(`Failed to archive listing: ${error.message}`)
      return { id: target, newItems: [] }
    }
  }

  return async () => ({ id: null, newItems: [] })
}

/** What an approval changed, as What changed says it (changeParts.ts).
 *  Best-effort, like the log itself: a hiccup here leaves the change saying
 *  "updated", never fails the approval. */
async function saidForVisitors(community: string, payload: ResourceSubmission, say: (category: CategoryConfig) => ChangePart[]): Promise<ChangePart[] | undefined> {
  try {
    const category = await categoryOf(community, payload.category)
    return category ? say(category) : undefined
  } catch (err) {
    console.error('[activity] could not work out what changed:', err)
    return undefined
  }
}

// When a listing with tag fields is approved, add any newly-typed tags to the
// vocabulary so future submitters can pick them. Best-effort — a vocab hiccup
// shouldn't block approving the listing.
async function growTagVocabulary(community: string, payload: ResourceSubmission): Promise<void> {
  try {
    const category = await categoryOf(community, payload.category)
    if (!category) return
    // One upsert per tag field, side by side.
    await Promise.all(
      category.detailFields.flatMap((field) => {
        if (field.type !== 'tags' || !field.tagGroup) return []
        const labels = payload.details?.[field.key]
        return Array.isArray(labels) && labels.length > 0 ? [upsertTags(community, labels as string[], field.tagGroup)] : []
      }),
    )
  } catch (err) {
    console.error('[submissions] growTagVocabulary failed:', err)
  }
}

// Approving a category creates the category, then its first listing (approved).
/** A new category and its first listing. The address's map point is looked
 *  up first, before the claim, and the returned write makes the category
 *  and the listing together: if the listing can't go in, the category comes
 *  back out, so approving again doesn't make "label-2" beside an empty one
 *  (Nov 21, the save survey). */
async function prepareCategory(submission: SubmissionRow): Promise<() => Promise<void>> {
  if (submission.operation !== 'create') {
    throw new Error(`Unsupported category operation: ${submission.operation}`)
  }
  const payload = submission.payload as unknown as CategorySubmissionPayload
  const first = payload.firstListing
  const geo = first.geo ?? (first.address?.trim() ? await geocode(first.address) : null)
  return () => applyCategory(submission, payload, geo)
}

async function applyCategory(submission: SubmissionRow, payload: CategorySubmissionPayload, geo: Awaited<ReturnType<typeof geocode>> | undefined): Promise<void> {
  const first = payload.firstListing
  const category = await createCategory(submission.community_id, {
    label: payload.label,
    icon: payload.icon,
    description: payload.description,
    upvotesEnabled: payload.upvotesEnabled,
  })

  const { error } = await getAdminClient().from('resource').insert({
    community_id: submission.community_id,
    category: category.id,
    name: first.name.trim(),
    anchor_id: first.anchorId || 'community',
    distance: null,
    address: first.address.trim(),
    phone: first.phone?.trim() || null,
    details: geo ? { geo } : {},
    status: 'approved',
    submitted_by: submission.submitted_by,
    reviewed_at: new Date().toISOString(),
  })
  if (error) {
    const { error: backErr } = await getAdminClient().from('category').delete().eq('community_id', submission.community_id).eq('id', category.id)
    if (backErr) reportServerError(`[submissions] a new category (${category.id}) stays with no listing: its first listing failed, and so did taking it back out`, backErr.message)
    throw new Error(`Failed to create first listing: ${error.message}`)
  }
}
