import { revalidateTag } from 'next/cache'
import type { SubmissionRow } from '@/types'
import { TAGS } from './cacheTags'
import { getCategoryById } from './categoryStore'
import { sendStatusChangeDigest } from './email'
import { websiteKeyOf } from './googleJob'
import { keepPagesRead, pageBaseline } from './hoursJobRun'
import { readDraft } from './placeDraft'
import { getResourceRowById } from './resourceStore'
import { reportServerError } from './serverError'
import { loadSyncableListing, syncOneListing } from './syncListing'

// What follows a place going on the guide, after the answer: one approved in
// To do (api/admin/submissions/[id]) and many added at once while setting up
// (api/admin/setup/found). Server-only.

/** A new place whose times or hours were read from its own site when it was
 *  drafted: those pages are its sources from now on, so tonight's run reads
 *  them and doesn't go looking for them again (hoursJobRun.ts,
 *  keepPagesRead). `asRead`: approved as it was read, so that reading is
 *  each page's baseline; one the admin changed first is compared with its
 *  pages tonight. */
export async function keepSourcesRead(community: string, submission: Pick<SubmissionRow, 'operation' | 'target_id' | 'payload'>, asRead: boolean): Promise<void> {
  const pagesRead = submission.operation === 'create' ? (readDraft((submission.payload as { draft?: unknown } | null)?.draft)?.pages ?? []) : []
  if (!pagesRead.length || !submission.target_id) return
  try {
    const resource = await getResourceRowById(submission.target_id, community)
    const category = resource ? await getCategoryById(community, resource.category) : null
    if (!resource || !category) return
    const key = websiteKeyOf(category)
    const site = key ? (resource.details as Record<string, unknown> | null)?.[key] : null
    await keepPagesRead(community, { id: resource.id, name: resource.name }, typeof site === 'string' && site.trim() ? site.trim() : null, pagesRead, asRead ? pageBaseline(resource, category) : null)
  } catch (err) {
    reportServerError('[admin/submissions/:id] Keeping the pages read failed:', err)
  }
}

/** The Google sync of a listing just approved, after the response. What it
 *  writes reaches the site by its own invalidation: the wrapper's ran before
 *  the response. Its listings' tag with 'days', not 'max' — the same tag and
 *  profile as the wrapper's would be dropped, as Next runs only the
 *  revalidations an after() callback adds that weren't already pending
 *  (revalidation-utils' diffRevalidationState). Either profile marks it
 *  stale at once and serves the old copy while the new one renders.
 *
 *  The page entries come round again with the save's second pass, 5s after
 *  the response (revalidateAfterInFlightRenders.ts), which catches a render
 *  in flight at this invalidation when Google answers within it, as it
 *  does; tonight's run settles one that doesn't. */
export async function syncApprovedListing(community: string, listingId: string): Promise<void> {
  try {
    const row = await loadSyncableListing(community, listingId)
    if (!row || row.details.googleSyncedAt) return
    const result = await syncOneListing(row)
    if (result.outcome !== 'synced') return
    revalidateTag(TAGS.resources(community), 'days')
    // The cron digests these for a whole run; a sync that happens here
    // would otherwise discover a closure and tell nobody. A permanent one
    // still files its own submission from inside syncOneListing.
    if (result.statusChange) {
      await sendStatusChangeDigest([result.statusChange]).catch((err) =>
        reportServerError('[admin/submissions/:id] Status digest failed:', err),
      )
    }
  } catch (err) {
    reportServerError('[admin/submissions/:id] Post-approval sync failed:', err)
  }
}
