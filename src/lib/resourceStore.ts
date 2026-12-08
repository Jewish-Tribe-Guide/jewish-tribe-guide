import { cacheLife, cacheTag } from 'next/cache'
import { atMostAtOnce } from './atMostAtOnce'
import { TAGS } from './cacheTags'
import { getAdminClient } from './supabase/admin'
import type { CategoryConfig } from './categories'
import { isValidPhone, isHttpUrl } from './validation'
import { LIMITS, tooLong, oversizedField } from './limits'
import { getVoteCounts } from './voteStore'
import type { ResourceRow, DirectoryResource, ResourceSubmission } from '@/types'
import { normalizeRow } from './resourceShape'
import { publicEruvStatus } from './eruvFieldTypes'
import type { AdminPlace } from './adminPlaces'
import { readAll } from '@/lib/readAll'
import { isHidden, readOnSite } from './hiddenPlaces'
import { patchListing } from './listingPatch'

export { normalizeRow } from './resourceShape'

// ── Reads ──────────────────────────────────────────────────────────────────────

// Approved resources for a category. Listings are no longer hospital-scoped —
// every listing shows under every hospital, and distance to the selected hospital
// is computed on the client from the listing's geocoded coordinates.
export async function listApprovedResources(
  community: string,
  opts: { category?: string; withHidden?: boolean } = {},
): Promise<DirectoryResource[]> {
  'use cache'
  // Tagged per community rather than per category: approving a listing, an
  // edit, and an archive all change one category's list, but the admin write
  // paths don't reliably know which — and a stale directory is the failure
  // that matters here, not one extra query.
  cacheTag(TAGS.resources(community))
  // Upvote counts ride along in this result, so they're as stale as the list.
  // That's the right trade for a soft signal: an hour-old vote tally is fine,
  // and making it live would mean giving up caching the listings themselves.
  cacheLife('hours')

  const page = (from: number, to: number) => {
    let query = getAdminClient()
      .from('resource')
      .select('*')
      .eq('community_id', community)
      .eq('status', 'approved')
    if (opts.category) query = query.eq('category', opts.category)
    return query.order('id').range(from, to)
  }

  // The votes alongside, not after: two trips at once (Nov 20).
  const [{ data, error }, counts] = await Promise.all([readAll(page), getVoteCounts(community)])
  if (error) throw new Error(`Failed to load resources: ${error.message}`)

  // A hidden place is left out of everything the public sees; a watch or an
  // admin tool asks for it (hiddenPlaces.ts). Filtered here rather than in
  // the query, so a database before migration 137 reads as nothing hidden.
  const rows = (data as ResourceRow[]).filter((r) => opts.withHidden || !isHidden(r)).map(normalizeRow)
  return rows.map((r) => withoutPrivateDetails({ ...r, upvotes: counts.get(r.id) ?? 0 }))
}

/** A listing as the public sees it: an eruv status field says its status
 *  comes by email, never from which address (an admin's; publicEruvStatus).
 *  By shape, as this read knows no field types: no other field's value is
 *  an object with an `email`. */
export function withoutPrivateDetails(r: DirectoryResource): DirectoryResource {
  let out: DirectoryResource | null = null
  for (const [k, v] of Object.entries(r)) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || typeof (v as Record<string, unknown>).email !== 'string') continue
    out ??= { ...r }
    ;(out as Record<string, unknown>)[k] = publicEruvStatus(v)
  }
  return out ?? r
}

// Fetches a single listing by id (any status). Used to prefill the edit form.
// `community` is required, and scopes the lookup so an id belonging to a
// DIFFERENT community can't be read through this function — `id` alone is a
// real UUID primary key here (unlike category/form's composite keys), so
// nothing else stops that on its own. It used to be optional, which meant a
// forgotten argument silently turned into a cross-community read; every caller
// already passed one, so requiring it costs nothing and makes the omission a
// compile error instead.
export async function getResourceById(id: string, community: string): Promise<DirectoryResource | null> {
  const row = await getResourceRowById(id, community)
  return row ? normalizeRow(row) : null
}

/** The same lookup, un-normalized. normalizeRow spreads `details` onto the
 *  row and drops the object itself, which is exactly what a diff needs to
 *  read — so anything comparing a listing field-by-field (the moderation
 *  queue's before/after, and the notification emails) wants the raw row. */
export async function getResourceRowById(id: string, community: string): Promise<ResourceRow | null> {
  // The type already demands one; this catches an empty string or a value cast
  // through `any`, either of which would otherwise query for community_id = ''
  // and quietly find nothing (or, if the filter were skipped, everything).
  if (!community) throw new Error('getResourceRowById requires a community')

  const { data, error } = await getAdminClient()
    .from('resource')
    .select('*')
    .eq('id', id)
    .eq('community_id', community)
    .maybeSingle()

  if (error) throw new Error(`Failed to load resource: ${error.message}`)
  return (data as ResourceRow) ?? null
}

// ── Archived listings (admin) ────────────────────────────────────────────────
// A listing "removal" (an approved delete-type submission — see
// submissionStore.ts) is a soft delete: the row moves to status='archived'
// instead of being dropped, so it never shows publicly but stays recoverable.
// Nothing purges these on its own, so without an admin view they'd just
// accumulate forever — these back that view.

// Archived listings, newest-removed first, for one community. Any status
// other than 'archived' is out of scope here — this is specifically the
// cleanup queue.
export async function listArchivedResources(community: string): Promise<ResourceRow[]> {
  const { data, error } = await readAll((from, to) => getAdminClient()
    .from('resource')
    .select('*')
    .eq('community_id', community)
    .eq('status', 'archived')
    .order('reviewed_at', { ascending: false }).order('id').range(from, to))

  if (error) throw new Error(`Failed to load archived listings: ${error.message}`)
  return data as ResourceRow[]
}

// Un-archives a listing back to 'approved' — it reappears on the public site
// exactly as it was. Scoped to currently-archived rows so this can't be used
// to force an unrelated pending/rejected row live, and to the given
// community so an id can't be restored through a different community's
// admin console than the one it actually belongs to.
export async function restoreResource(id: string, community: string): Promise<ResourceRow | null> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .update({ status: 'approved', reviewed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('community_id', community)
    .eq('status', 'archived')
    .select('*')
    .maybeSingle()

  if (error) throw new Error(`Failed to restore listing: ${error.message}`)
  return data as ResourceRow | null
}

// Permanently deletes an archived listing (votes/tags cascade via FK) —
// irreversible. Scoped to currently-archived rows for the same reason as
// restoreResource, and to the given community for the same cross-community
// reason.
export async function hardDeleteArchivedResource(id: string, community: string): Promise<boolean> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .delete()
    .eq('id', id)
    .eq('community_id', community)
    .eq('status', 'archived')
    .select('id')
    .maybeSingle()

  if (error) throw new Error(`Failed to permanently delete listing: ${error.message}`)
  return !!data
}

/** Switches a place off the site, or on again (the On the site switch on
 *  its admin page). Only a place that's on the site or hidden: an archived
 *  one comes back through the bin. Returns the row, or null when there was
 *  no such place. Writes nothing to the activity log: What changed says
 *  nothing either way (api/admin/listings/[id]/hidden). */
export async function setResourceHidden(id: string, community: string, hidden: boolean): Promise<ResourceRow | null> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .update({ hidden_at: hidden ? new Date().toISOString() : null })
    .eq('id', id)
    .eq('community_id', community)
    .eq('status', 'approved')
    .select('*')
    .maybeSingle()
  if (error) {
    if (/hidden_at/.test(error.message)) throw new Error('Hiding a place needs migration 137 (hidden_places) first.')
    throw new Error(`Failed to switch the place: ${error.message}`)
  }
  return data as ResourceRow | null
}

// Every listing an admin looks after, on the site or archived, for Places
// (the admin redesign's step 3). Uncached: an admin's own edit shows at once.
export async function listResourcesForAdmin(community: string): Promise<ResourceRow[]> {
  const { data, error } = await readAll((from, to) => getAdminClient()
    .from('resource')
    .select('*')
    .eq('community_id', community)
    .in('status', ['approved', 'archived']).order('id').range(from, to))

  if (error) throw new Error(`Failed to load listings: ${error.message}`)
  return data as ResourceRow[]
}

/** A community's live places in some categories, out of the read above.
 *
 *  Every Watches job used to read its own slice of the places, and only
 *  once the categories had answered: eight reads of one table, a round
 *  trip apart, when the tab loads them all at once (Nov 24: the jobs read
 *  took 2.2s at p75 on the live site). A job now starts listResourcesForAdmin
 *  beside its categories and keeps its own with this: inside shareReads the identical reads
 *  are one, and none waits on the categories (watchJobPlaces.test.ts). */
export function approvedIn(rows: readonly ResourceRow[], categories: readonly Pick<CategoryConfig, 'id'>[]): ResourceRow[] {
  const ids = new Set(categories.map((c) => c.id))
  return ids.size ? rows.filter((r) => r.status === 'approved' && ids.has(r.category)) : []
}

/** How many places each category has on the site, for Category pages' rows
 *  ("71 places"): hidden ones aren't. Uncached, like Places. */
export async function countApprovedByCategory(community: string): Promise<Record<string, number>> {
  const { data, error } = await readOnSite((onSite) => readAll((from, to) => {
    const q = getAdminClient()
      .from('resource')
      .select('category')
      .eq('community_id', community)
      .eq('status', 'approved')
    return (onSite ? q.is('hidden_at', null) : q).order('id').range(from, to)
  }))

  if (error) throw new Error(`Failed to count listings: ${error.message}`)
  const counts: Record<string, number> = {}
  for (const { category } of (data ?? []) as { category: string }[]) counts[category] = (counts[category] ?? 0) + 1
  return counts
}

/** A listing as Places lists it. `takesAddress`: whether its category asks
 *  for an address at all, so a WhatsApp group never shows as missing one. */
export function toAdminPlace(row: ResourceRow, takesAddress: boolean): AdminPlace {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    status: row.status === 'archived' ? 'archived' : 'approved',
    hidden: isHidden(row),
    hasAddress: !takesAddress || !!row.address?.trim(),
    changedAt: row.reviewed_at ?? row.created_at,
    listing: normalizeRow(row),
  }
}

// ── Validation ───────────────────────────────────────────────────────────────

// Validates a listing submission payload against its category. `category` is the
// resolved CategoryConfig (or null if the category doesn't exist). Returns error
// strings (empty = valid).
export function validateSubmission(
  submission: ResourceSubmission,
  category: CategoryConfig | null,
): string[] {
  const errs: string[] = []

  if (!category) errs.push('Please choose a valid category.')
  if (!submission.name?.trim()) errs.push('Name is required.')
  // Categories without an address (e.g. WhatsApp groups) skip the requirement —
  // other listings need one (distance to each hospital is computed from it).
  if (category?.hasAddress !== false && !submission.address?.trim()) {
    errs.push('Address is required.')
  }
  if (category?.hasPhone !== false && submission.phone?.trim() && !isValidPhone(submission.phone)) {
    errs.push('Please enter a valid phone number.')
  }

  // Required category-specific fields (only those currently visible via showIf).
  for (const field of category?.detailFields ?? []) {
    if (!field.required) continue
    if (field.showIf && submission.details?.[field.showIf.field] !== field.showIf.equals) continue
    const value = submission.details?.[field.key]
    if (value === undefined || value === null || String(value).trim() === '') {
      errs.push(`${field.label} is required.`)
    }
  }

  // URL fields render as clickable link buttons on approved cards, and an
  // 'image' field's value becomes an <img>/next/image src (see CategoryIcon)
  // — both only allow http/https so a `javascript:`/`data:` value can't be
  // smuggled in. The upload route itself only ever returns an https storage
  // URL; this also covers the "…or paste an image URL directly" fallback in
  // ImageUploadField, which accepts arbitrary typed text.
  for (const field of category?.detailFields ?? []) {
    if (field.type !== 'url' && field.type !== 'image') continue
    const value = submission.details?.[field.key]
    if (typeof value === 'string' && value.trim() && !isHttpUrl(value)) {
      errs.push(`${field.label} must be a valid http(s) link.`)
    }
  }

  // Size caps — keep junk out of the queue and bound geocode/email cost.
  if (tooLong(submission.name, LIMITS.name)) errs.push('Name is too long.')
  if (tooLong(submission.address, LIMITS.address)) errs.push('Address is too long.')
  if (tooLong(submission.phone, LIMITS.phone)) errs.push('Phone number is too long.')
  if (oversizedField(submission.details)) errs.push('One of the fields is too long.')

  return errs
}

// ── Field removal cleanup ────────────────────────────────────────────────────
// When an admin turns off address/phone or deletes a detail field from a
// category that already has listings, the old values would otherwise sit
// orphaned in `resource.address`/`phone`/`details` forever — invisible (the
// card no longer renders a field the category doesn't declare) but still in
// the database. These let the category editor warn how many listings are
// affected, then actually wipe that data when the admin confirms.

// Detail keys that only make sense alongside a real address (Google Places
// sync results) — cleared together with `address` since they'd otherwise
// reference a place no longer shown anywhere.
const ADDRESS_DERIVED_DETAIL_KEYS = ['geo', 'placeId', 'googleSyncedAt', 'businessStatus', 'googleDescription']

function hasValue(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return false
  if (Array.isArray(v)) return v.length > 0
  return true
}

/** How many of a category's listings currently have data in the given
 *  field(s) — used to warn an admin before they remove a field that would
 *  orphan real data. Counts listings of every status (pending/approved/
 *  rejected), same scope `deleteCategory` uses.
 *
 *  Scoped to `community` because `resource.category` is a plain text column
 *  with no foreign key to a specific community's category row (see
 *  applyFieldOptionRenames' own note) — two communities can each have a
 *  category with the same id (e.g. both slugify a "Groceries" category to
 *  'grocery'), and without this filter, editing one community's category
 *  would count — and, in clearCategoryFieldData/applyFieldOptionRenames
 *  below, actually mutate — the OTHER community's listings in the
 *  same-named category too. */
export async function countCategoryFieldUsage(
  community: string,
  categoryId: string,
  opts: { address?: boolean; phone?: boolean; fieldKeys?: string[] },
): Promise<{ address: number; phone: number; fields: Record<string, number> }> {
  const { data, error } = await readAll((from, to) => getAdminClient()
    .from('resource')
    .select('address, phone, details')
    .eq('community_id', community)
    .eq('category', categoryId).order('id').range(from, to))
  if (error) throw new Error(`Failed to check existing listings: ${error.message}`)

  const rows = (data ?? []) as { address: string | null; phone: string | null; details: Record<string, unknown> }[]
  const fields: Record<string, number> = {}
  for (const key of opts.fieldKeys ?? []) fields[key] = 0

  let address = 0
  let phone = 0
  for (const row of rows) {
    if (opts.address && hasValue(row.address)) address++
    if (opts.phone && hasValue(row.phone)) phone++
    for (const key of opts.fieldKeys ?? []) {
      if (hasValue(row.details?.[key])) fields[key]++
    }
  }
  return { address, phone, fields }
}

/** A category's listings are written this many at a time when a field is
 *  cleared or an option renamed (Nov 20): one at a time, a few hundred
 *  listings (Food) took long enough to risk the admin's save timing out. */
const LISTING_WRITES_AT_ONCE = 10

/** Actually clears the given field(s) from every listing in a category —
 *  irreversible. Called only after the admin has confirmed against the
 *  counts from `countCategoryFieldUsage`. Scoped to `community` for the same
 *  cross-community-collision reason as countCategoryFieldUsage. */
export async function clearCategoryFieldData(
  community: string,
  categoryId: string,
  opts: { address?: boolean; phone?: boolean; fieldKeys?: string[] },
): Promise<{ updated: number }> {
  const supabase = getAdminClient()
  const { data, error } = await readAll((from, to) => supabase
    .from('resource')
    .select('id, address, phone, details')
    .eq('community_id', community)
    .eq('category', categoryId).order('id').range(from, to))
  if (error) throw new Error(`Failed to load existing listings: ${error.message}`)

  const rows = (data ?? []) as { id: string; address: string | null; phone: string | null; details: Record<string, unknown> }[]
  const writes: { id: string; before: Record<string, unknown>; details: Record<string, unknown>; columns: { address?: null; phone?: null } }[] = []

  for (const row of rows) {
    const update: { address?: null; phone?: null } = {}
    if (opts.address && hasValue(row.address)) update.address = null
    if (opts.phone && hasValue(row.phone)) update.phone = null

    let details: Record<string, unknown> | null = null
    const keysToStrip = [
      ...(opts.address ? ADDRESS_DERIVED_DETAIL_KEYS : []),
      ...(opts.fieldKeys ?? []).flatMap((k) => [k, `${k}_sometimes`, `${k}_schedules`]),
    ]
    for (const key of keysToStrip) {
      if (key in row.details) {
        details ??= { ...row.details }
        delete details[key]
      }
    }
    if (!details && Object.keys(update).length === 0) continue
    writes.push({ id: row.id, before: row.details, details: details ?? row.details, columns: update })
  }

  // Only the keys cleared, so a listing's other details saved meanwhile stay.
  await atMostAtOnce(LISTING_WRITES_AT_ONCE, writes, async ({ id, before, details, columns }) => {
    try {
      await patchListing(community, id, before, details, { columns })
    } catch (e) {
      throw new Error(`Failed to clear data for a listing: ${(e as Error).message}`)
    }
  })
  return { updated: writes.length }
}

/** How many of a category's listings currently store the OLD value of a
 *  select/tags field option the admin is about to rename — checked before
 *  offering to cascade the rename (see applyFieldOptionRenames). Handles both
 *  a single stored string and a multiSelect array. Scoped to `community` for
 *  the same cross-community-collision reason as countCategoryFieldUsage. */
export async function countFieldOptionUsage(
  community: string,
  categoryId: string,
  renames: { fieldKey: string; oldValue: string; newValue: string }[],
): Promise<{ fieldKey: string; oldValue: string; newValue: string; count: number }[]> {
  const { data, error } = await readAll((from, to) => getAdminClient()
    .from('resource')
    .select('details')
    .eq('community_id', community)
    .eq('category', categoryId).order('id').range(from, to))
  if (error) throw new Error(`Failed to check existing listings: ${error.message}`)

  const rows = (data ?? []) as { details: Record<string, unknown> }[]
  return renames.map((r) => {
    let count = 0
    for (const row of rows) {
      const v = row.details?.[r.fieldKey]
      const arr = Array.isArray(v) ? v : v !== undefined && v !== null && v !== '' ? [v] : []
      if (arr.includes(r.oldValue)) count++
    }
    return { ...r, count }
  })
}

/** Migrates listings whose select/tags field(s) reference an option's old
 *  value to its new one — called only after the admin has confirmed against
 *  the counts from countFieldOptionUsage. Deliberately separate from
 *  clearCategoryFieldData: this replaces a value in place rather than
 *  removing it, so a rename doesn't silently orphan existing listings the way
 *  editing an option's text in the raw options list otherwise would. */
export async function applyFieldOptionRenames(
  community: string,
  categoryId: string,
  renames: { fieldKey: string; oldValue: string; newValue: string }[],
): Promise<{ updated: number }> {
  if (renames.length === 0) return { updated: 0 }
  const supabase = getAdminClient()
  const { data, error } = await readAll((from, to) => supabase
    .from('resource')
    .select('id, details')
    .eq('community_id', community)
    .eq('category', categoryId).order('id').range(from, to))
  if (error) throw new Error(`Failed to load existing listings: ${error.message}`)

  const rows = (data ?? []) as { id: string; details: Record<string, unknown> }[]
  const writes: { id: string; before: Record<string, unknown>; details: Record<string, unknown> }[] = []

  for (const row of rows) {
    let details: Record<string, unknown> | null = null
    for (const r of renames) {
      const v = row.details?.[r.fieldKey]
      if (Array.isArray(v)) {
        if (!v.includes(r.oldValue)) continue
        details ??= { ...row.details }
        // Dedupe in case the new value was somehow already present alongside
        // the old one (e.g. a multiSelect field with both selected).
        details[r.fieldKey] = Array.from(new Set(v.map((x) => (x === r.oldValue ? r.newValue : x))))
      } else if (v === r.oldValue) {
        details ??= { ...row.details }
        details[r.fieldKey] = r.newValue
      }
    }
    if (details) writes.push({ id: row.id, before: row.details ?? {}, details })
  }

  await atMostAtOnce(LISTING_WRITES_AT_ONCE, writes, async ({ id, before, details }) => {
    try {
      await patchListing(community, id, before, details)
    } catch (e) {
      throw new Error(`Failed to migrate a listing's data: ${(e as Error).message}`)
    }
  })
  return { updated: writes.length }
}
