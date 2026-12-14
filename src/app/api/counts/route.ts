import { reportServerError } from '@/lib/serverError'
import { getAdminClient } from '@/lib/supabase/admin'
import { enforceRateLimit } from '@/lib/rateLimit'
import { communitySlugFromRequest, listCommunities, resolveCommunity } from '@/lib/communityStore'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCategories } from '@/lib/categoryStore'
import { placesShown } from '@/lib/allPlaces'
import { listNights } from '@/lib/nightsStore'
import { listChangeLog } from '@/lib/changesStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { changesLinked } from '@/lib/siteSettings'
import { siteCounts } from '@/lib/siteCounts'
import { dayInTimezone, normalizeSearchMiss } from '@/lib/activity'

// POST /api/counts   body: { community, kind: 'listing_view' | 'search_miss', key }
// Adds one to today's count: a listing opened, or a search that found
// nothing. Totals only: no token, no IP, nothing about who. Sent with
// navigator.sendBeacon from lib/countEvent.ts, so it never delays the page.
//
// Groundwork for the week-later "41 people have looked at Joy Cafe" email and
// the admin's list of searches that found nothing; nothing reads it yet.
// A made-up listing id or community is dropped by bump_daily_count itself.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'counts', { limit: 60, windowSec: 60 })
  if (limited) return limited

  let body: { community?: unknown; kind?: unknown; key?: unknown }
  try {
    body = JSON.parse(await request.text())
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }

  const kind = body.kind
  let key: string | null = null
  if (kind === 'listing_view') key = typeof body.key === 'string' && UUID.test(body.key) ? body.key.toLowerCase() : null
  else if (kind === 'search_miss') key = normalizeSearchMiss(body.key)
  if (!key) return Response.json({ ok: false }, { status: 400 })

  const community = (await listCommunities()).find((c) => c.slug === body.community)
  if (!community) return Response.json({ ok: false }, { status: 400 })

  const { error } = await getAdminClient().rpc('bump_daily_count', {
    p_community: community.slug,
    p_kind: kind,
    p_key: key,
    p_day: dayInTimezone(community.timezone, new Date()),
  })
  if (error) {
    reportServerError('[counts] bump failed:', error)
    return Response.json({ ok: false }, { status: 502 })
  }
  return new Response(null, { status: 204 })
}

// GET /api/counts?community= — the phone home's three numbers (siteCounts.ts):
// places (as All places lists them: allPlaces.ts), the places tonight's checks validated, and the changes in What
// changed's 30 days. `linked` says whether Activity is on a tab or a link,
// so the numbers can open their pages there. Every read is cached; shared at
// the CDN for ten minutes, as /api/checks is.
export async function GET(request: Request) {
  // Every phone home asks once, and every read behind it is cached, so the
  // ceiling is higher than /api/checks': at 60, one machine running the
  // e2e suite (every home it opens asks) was refused (Dec 14).
  const limited = await enforceRateLimit(request, 'counts-read', { limit: 240, windowSec: 60 })
  if (limited) return limited
  try {
    const community = await resolveCommunity(communitySlugFromRequest(request))
    const [listings, categories, nights, log, settings] = await Promise.all([
      listApprovedResources(community.slug),
      listCategories(community.slug),
      listNights(community.slug).catch(() => []),
      listChangeLog(community.slug).catch(() => []),
      getSiteSettings(community.slug),
    ])
    const counts = siteCounts({ places: placesShown(listings, categories).length, nights, log, now: Date.now(), timezone: community.timezone })
    return Response.json(
      { ok: true, ...counts, linked: changesLinked(settings) },
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=600' } },
    )
  } catch (err) {
    reportServerError('[counts] GET failed:', err)
    return Response.json({ ok: false }, { status: 502 })
  }
}
