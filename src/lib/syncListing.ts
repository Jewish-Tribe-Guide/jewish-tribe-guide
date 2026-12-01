import { reportServerError } from '@/lib/serverError'
import { getAdminClient } from '@/lib/supabase/admin'
import { patchListing } from '@/lib/listingPatch'
import { fetchPlaceSync, nextGoogleFields, syncMayWrite, type OwnableSyncField } from '@/lib/googlePlaces'
import { submitGoogleClosure } from '@/lib/submissionStore'
import type { StatusChange } from '@/lib/email'
import { listCategories } from '@/lib/categoryStore'
import { sourceOn } from '@/lib/fieldSources'
import type { CategoryConfig } from '@/lib/categories'

// ─────────────────────────────────────────────────────────────────────────────
// Syncing ONE listing against Google Places.
//
// Extracted from the nightly cron's loop so the same code — the same field
// ownership rules, the same closure routing, the same transition recording —
// can also run the moment a listing is approved, and on demand from the admin
// console. The alternative was a second, simpler implementation for the
// one-listing case, which is exactly how two paths drift until they disagree
// about which fields Google is allowed to overwrite.
//
// Syncing on approval is what makes "a listing with a place id that has never
// synced" stop being a state the app can be in. That state was invisible:
// it fell through every section of the sync-coverage report, the business
// status override couldn't reach it, and a shop Google had marked closed
// showed as open until the next nightly run happened to pick it up.
// ─────────────────────────────────────────────────────────────────────────────

export type SyncedRow = {
  id: string
  name: string
  phone: string | null
  address: string | null
  details: Record<string, unknown>
  category: string
  community_id: string
}

export type SyncOneResult =
  | { outcome: 'failed' }
  | { outcome: 'synced'; statusChange: StatusChange | null; flaggedClosed: boolean }

// The category's Website field key, matched by label — same convention
// useListingDraft's address-pick autofill uses, since categories predate a fixed
// key convention for this field. Cached per community so a run with many
// listings across few categories doesn't refetch the same category list once
// per row.
const categoriesCache = new Map<string, Promise<CategoryConfig[]>>()

async function categoryOf(communityId: string, categoryId: string): Promise<CategoryConfig | undefined> {
  let categories = categoriesCache.get(communityId)
  if (!categories) {
    categories = listCategories(communityId)
    categoriesCache.set(communityId, categories)
  }
  return (await categories).find((c) => c.id === categoryId)
}

/** The Website field's key, unless its page switched Google off for it (board J1). */
export function googleWebsiteKey(category: Pick<CategoryConfig, 'detailFields'> | undefined): string | undefined {
  const f = category?.detailFields.find((f) => f.type === 'url' && f.label.trim().toLowerCase() === 'website')
  return f && sourceOn(f, 'google') ? f.key : undefined
}

/** Whether Google keeps the page's Hours (board J1): on unless switched off. */
export function googleKeepsHours(category: Pick<CategoryConfig, 'detailFields'> | undefined): boolean {
  const f = category?.detailFields.find((f) => f.key === 'hours')
  return !f || sourceOn(f, 'google')
}

/** Loads one listing in the shape syncOneListing needs. Null when it doesn't
 *  exist, isn't live, or has no place id to sync against.
 *
 *  The `approved` filter matches the nightly run's own query, and is not
 *  incidental: syncing an archived listing would ask Google about a place
 *  that's already been taken down, and a CLOSED_PERMANENTLY answer would file
 *  a fresh removal submission for it — putting a listing an admin just
 *  archived straight back into the moderation queue.
 *
 *  Only `community`'s: an admin's route passes its own, so one community's
 *  admin can't run a Google read on, and write to, another's listing by
 *  its id (the health sweep, Nov 20). */
export async function loadSyncableListing(community: string, resourceId: string): Promise<SyncedRow | null> {
  const { data } = await getAdminClient()
    .from('resource')
    .select('id,name,phone,address,details,category,community_id')
    .eq('community_id', community)
    .eq('id', resourceId)
    .eq('status', 'approved')
    .maybeSingle()
  const row = data as SyncedRow | null
  if (!row) return null
  return typeof row.details?.placeId === 'string' && row.details.placeId ? row : null
}

/** Which night of the week (0–6, counted in whole UTC days) a listing's
 *  full refresh falls on: from its id, so it's the same night every week
 *  and the listings spread evenly across the week. */
export function refreshNight(id: string): number {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % 7
}

/**
 * Refreshes one listing from Google Places and writes the result.
 *
 * Does NOT revalidate cached content — the caller decides, since the nightly
 * run does it once for a whole batch rather than once per listing.
 */
export async function syncOneListing(row: SyncedRow, { statusOnly = false }: { statusOnly?: boolean } = {}): Promise<SyncOneResult> {
  const placeId = String(row.details.placeId)
  const sync = await fetchPlaceSync(placeId, { statusOnly })

  if (!sync) {
    // Persisted (not just counted) so admins can see which specific
    // listings are failing, not just how many — see the sync-coverage
    // report in the admin Metrics tab. Cleared on the next successful
    // sync below, so a stale failure never lingers once Google recovers.
    try {
      await patchListing(row.community_id, row.id, row.details, {
        ...row.details,
        lastSyncError: 'Google Places request failed (network error or bad place id).',
        lastSyncFailedAt: new Date().toISOString(),
      })
    } catch (e) {
      reportServerError(`[sync] ${row.id}: Google didn’t answer, and saying so failed too`, (e as Error).message)
    }
    return { outcome: 'failed' }
  }

  // Only asked whether it's still open (the nightly run, most nights): its
  // hours and the rest weren't refreshed, so "Synced from Google · updated"
  // keeps the date they were. A full sync asks whether it's open too, so
  // both stamp googleStatusCheckedAt: the nightly run takes the
  // longest-unasked listings first by it (sync-hours).
  const at = new Date().toISOString()
  const details: Record<string, unknown> = {
    ...row.details,
    ...(statusOnly ? { googleStatusCheckedAt: at } : { googleSyncedAt: at, googleStatusCheckedAt: at }),
  }
  delete details.lastSyncError
  delete details.lastSyncFailedAt

  // businessStatus is a Google-only concept with no curated counterpart —
  // always refreshed, unlike everything below.
  //
  // The transition is recorded alongside the value: businessStatus used to be
  // simply overwritten, so there was no way to know a listing had just closed
  // (or just reopened), no way to notify on it, and no way to tell a two-day-old
  // closure from a two-year-old one.
  let statusChange: StatusChange | null = null
  if (sync.businessStatus) {
    const previous = typeof row.details.businessStatus === 'string' ? row.details.businessStatus : 'UNKNOWN'
    if (previous !== sync.businessStatus) {
      details.businessStatusBefore = previous
      details.businessStatusChangedAt = new Date().toISOString()
      statusChange = {
        name: row.name,
        category: row.category,
        from: previous,
        to: sync.businessStatus,
        communitySlug: row.community_id,
      }
    }
    details.businessStatus = sync.businessStatus
  }
  // What Google says the place is, refreshed like the status on every
  // ask: Google's own, with nothing curated to protect (tracker 111).
  if (sync.types) details.googleTypes = sync.types
  // Everything else is written only where Google owns the field: one it
  // filled itself, or one still empty. See syncMayWrite in googlePlaces.ts.
  const wrote: OwnableSyncField[] = []
  const update: {
    name?: string
    phone?: string
    address?: string
  } = {}

  if (sync.name && syncMayWrite(row.details, 'name', row.name)) {
    update.name = sync.name
    wrote.push('name')
  }
  const category = await categoryOf(row.community_id, row.category)
  if (sync.hours && googleKeepsHours(category) && syncMayWrite(row.details, 'hours', row.details?.hours)) {
    details.hours = sync.hours
    wrote.push('hours')
  }
  if (sync.phone && syncMayWrite(row.details, 'phone', row.phone)) {
    update.phone = sync.phone
    wrote.push('phone')
  }
  // Filling an address also keeps `geo` honest, so it stays gated on being
  // empty the same way it always was — now via the shared ownership rule.
  if (sync.address && syncMayWrite(row.details, 'address', row.address)) {
    update.address = sync.address
    wrote.push('address')
  }
  const websiteKey = googleWebsiteKey(category)
  if (sync.website && websiteKey && syncMayWrite(row.details, 'website', row.details?.[websiteKey])) {
    details[websiteKey] = sync.website
    wrote.push('website')
  }
  // Fixed key, unlike `website` — see useListingDraft's handlePlaceSelect
  // for the `googleDescription` convention.
  if (sync.description && syncMayWrite(row.details, 'description', row.details?.googleDescription)) {
    details.googleDescription = sync.description
    wrote.push('description')
  }

  details.googleFields = nextGoogleFields(row.details, wrote)

  // Its error checked (Nov 21, the save survey): unsaved, Google's answer
  // was counted as synced, and its closure or status change told of again
  // the next night, as if new.
  // Only what changed, so an edit saved while Google was asked stays
  // (listingPatch.ts).
  try {
    await patchListing(row.community_id, row.id, row.details, details, { columns: update })
  } catch (e) {
    reportServerError(`[sync] ${row.id}: Google’s answer couldn’t be saved`, (e as Error).message)
    return { outcome: 'failed' }
  }

  // Route permanent closures through the moderation queue so an admin can
  // review and approve before the listing is removed from the public directory.
  //
  // Skipped entirely when an admin has overridden the status: they have
  // already looked at this listing and said Google is wrong about it, so
  // filing a removal — and emailing about it — every single run would be
  // arguing with them daily. Google's answer is still recorded above, and
  // clearing the override lets this fire on the next run.
  let flaggedClosed = false
  if (sync.businessStatus === 'CLOSED_PERMANENTLY' && !row.details.businessStatusOverride) {
    try {
      const submission = await submitGoogleClosure(row.community_id, row.id)
      // Told of in the nightly email, with the rest of the night's finds.
      if (submission) flaggedClosed = true
    } catch (err) {
      reportServerError(`[sync] submitGoogleClosure failed for ${row.id}:`, err)
    }
  }

  return { outcome: 'synced', statusChange, flaggedClosed }
}
