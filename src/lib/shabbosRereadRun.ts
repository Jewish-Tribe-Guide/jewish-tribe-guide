// Friday afternoon's re-read of shul pages still without this Shabbos
// (shabbosReread.ts has the rules; /api/cron/shabbos-times runs it every
// hour). Each page is read as the morning run reads it (runAndRecord), so
// the AI reads only a page that changed; what one files is emailed to the
// admins at once (sendSubmissionNotification), as a newsletter's is.
// Server-only.

import { getAdminClient } from '@/lib/supabase/admin'
import { resolveCommunity } from '@/lib/communityStore'
import { candlesToday } from '@/lib/eruvReader'
import { listWatches } from '@/lib/watchStore'
import { isListingPageWatch, pageReadsFor } from '@/lib/listingPageWatch'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { normalizeRow } from '@/lib/resourceShape'
import { schedulesKey } from '@/lib/schedules'
import { dayInTimezone } from '@/lib/isoDay'
import { jobsOffByCommunity } from '@/lib/jobOff'
import { newMenuReadBudget } from '@/lib/menuWatchRun'
import { runSideBySide, sideBySideKeys } from '@/lib/watchRunOrder'
import { runAndRecord } from '@/lib/watchRunner'
import { aiReadsFor } from '@/lib/aiReadLog'
import { sendSubmissionNotification } from '@/lib/email'
import { reportServerError } from '@/lib/serverError'
import { comingSaturday, givesShabbos, inRereadHours, needsShabbosReread } from '@/lib/shabbosReread'
import type { ResourceRow, SubmissionRow } from '@/types'
import type { Watch } from '@/lib/watches'

/** No page read starts after this much of the route's five minutes. */
const START_NO_READ_AFTER_MS = 220_000

export type CommunityReread =
  | { community: string; ran: false; why: string }
  | { community: string; ran: true; read: number; filed: number; emailed: number; left: number; failed: string[] }

/** The pages of `community` read again now, if it is that time there. */
export async function rereadForShabbos(community: string, started = Date.now(), now = new Date()): Promise<CommunityReread> {
  const place = await resolveCommunity(community)
  const candles = await candlesToday({ latitude: place.mapCenter.lat, longitude: place.mapCenter.lng, timezone: place.timezone }, now)
  if (!inRereadHours(now, place.timezone, candles)) return { community, ran: false, why: 'not its Friday afternoon' }

  const { watches } = await listWatches(community)
  // A community that turned its shul pages off isn't read (jobOff.ts).
  if (jobsOffByCommunity(watches).get(community)?.has('times')) return { community, ran: false, why: 'its shul pages are turned off' }
  const pages = watches.filter((w) => w.active && w.resourceId && isListingPageWatch(w))
  if (!pages.length) return { community, ran: true, read: 0, filed: 0, emailed: 0, left: 0, failed: [] }

  // Read straight from the database, not the cached reads: a Shabbos
  // approved a minute ago must stop its page being read again.
  const ids = [...new Set(pages.map((w) => w.resourceId!))]
  const db = getAdminClient()
  const [{ data: rows, error }, { data: pending, error: pendingError }, categories] = await Promise.all([
    db.from('resource').select('*').eq('community_id', community).eq('status', 'approved').in('id', ids),
    db.from('submission').select('target_id, payload').eq('community_id', community).eq('status', 'pending').in('target_id', ids),
    listCategoriesUncached(community),
  ])
  if (error) throw new Error(`Couldn’t read the listings: ${error.message}`)
  if (pendingError) throw new Error(`Couldn’t read To do: ${pendingError.message}`)

  const saturday = comingSaturday(dayInTimezone(place.timezone, now))
  // Each listing due, by the key its weeks are under.
  const due = new Map<string, string>()
  for (const row of (rows ?? []) as ResourceRow[]) {
    const listing = normalizeRow(row) as unknown as Record<string, unknown> & { id: string; category: string }
    const category = categories.find((c) => c.id === listing.category)
    const reads = category && pageReadsFor(category)
    if (reads?.kind !== 'times') continue
    const key = schedulesKey(reads.key)
    const waiting = (pending ?? []).filter((p) => p.target_id === listing.id).map((p) => (p.payload as { details?: Record<string, unknown> } | null)?.details?.[key])
    if (needsShabbosReread({ schedules: listing[key], waiting, saturday })) due.set(listing.id, key)
  }
  const queue = pages.filter((w) => due.has(w.resourceId!))

  const told = new Set<string>()
  const budget = newMenuReadBudget(started + START_NO_READ_AFTER_MS)
  const failed: string[] = []
  let filed = 0
  let emailed = 0
  const { results, left } = await runSideBySide(queue, {
    keysOf: sideBySideKeys,
    mayStart: () => Date.now() - started <= START_NO_READ_AFTER_MS,
    run: async (watch: Watch) => {
      try {
        const { outcome } = await aiReadsFor(watch.url, () => runAndRecord(watch, undefined, budget))
        if (!outcome.ok) failed.push(watch.url)
        else if (outcome.filed > 0) {
          filed += outcome.filed
          emailed += await tellAdmins(community, watch.resourceId!, due.get(watch.resourceId!)!, saturday, told)
        }
        return outcome
      } catch (err) {
        reportServerError(`[shabbos-times] ${watch.url} failed:`, err)
        failed.push(watch.url)
        return null
      }
    },
  })
  return { community, ran: true, read: results.length, filed, emailed, left, failed }
}

/** Emails the admins each suggestion waiting for the listing that gives
 *  this Shabbos: Shabbos is hours off, so it can't wait for the nightly
 *  email. By what it gives, not when it was made: a part read again
 *  replaces the one waiting, keeping its id and date. Each once a run
 *  (`told`), though two of a shul's pages file. */
async function tellAdmins(community: string, listingId: string, key: string, saturday: string, told: Set<string>): Promise<number> {
  const { data, error } = await getAdminClient()
    .from('submission')
    .select('*')
    .eq('community_id', community)
    .eq('target_id', listingId)
    .eq('status', 'pending')
  if (error) {
    reportServerError('[shabbos-times] couldn’t read what was filed:', error)
    return 0
  }
  let sent = 0
  for (const row of (data ?? []) as SubmissionRow[]) {
    if (told.has(row.id) || !givesShabbos((row.payload as { details?: Record<string, unknown> }).details?.[key], saturday)) continue
    told.add(row.id)
    try {
      await sendSubmissionNotification(row)
      sent++
    } catch (err) {
      reportServerError('[shabbos-times] admin notification failed:', err)
    }
  }
  return sent
}

/** Every community's, each at once. */
export async function rereadAllForShabbos(started = Date.now()): Promise<CommunityReread[]> {
  const { data, error } = await getAdminClient().from('community').select('slug')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  return Promise.all(
    ((data ?? []) as { slug: string }[]).map((c) =>
      rereadForShabbos(c.slug, started).catch((err): CommunityReread => {
        reportServerError(`[shabbos-times] ${c.slug} failed:`, err)
        return { community: c.slug, ran: false, why: err instanceof Error ? err.message : String(err) }
      }),
    ),
  )
}
