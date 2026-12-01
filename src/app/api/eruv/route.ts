import { reportServerError } from '@/lib/serverError'
import { communitySlugFromRequest, resolveCommunity } from '@/lib/communityStore'
import { eruvMapsVersion, listEruvim, saveStatusRead } from '@/lib/eruvStore'
import { candlesToday, refreshStale } from '@/lib/eruvReader'
import { enforceRateLimit } from '@/lib/rateLimit'

// GET /api/eruv — each eruv's status (its name, page and phone with it, for
// the home screens, which load no listings), read again
// first from any eruv's page whose last read is past its window (15 minutes
// on Friday afternoon, 3 hours otherwise: eruvReader.ts). `available` is
// false without migration 074, and the page shows its old list.
//
// Shared at the CDN for a minute: the window is far longer, and a busy
// Friday shouldn't send every visitor through the reads. `mapsVersion` is
// what the maps are asked for under (eruvMapsVersion), so an admin's change
// to them shows within that minute, not the maps' hour.
//
// Not a copy of the listing (tracker 110, Nov 30): its other fields are the
// listing's, read from the listing as on any page. listEruvim gives none.

export const maxDuration = 30
const CACHE_CONTROL = 'public, max-age=0, s-maxage=60'

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, 'eruv', { limit: 60, windowSec: 60 })
  if (limited) return limited
  try {
    const community = await resolveCommunity(communitySlugFromRequest(request))
    const [{ eruvim, available }, mapsVersion] = await Promise.all([listEruvim(community.slug), eruvMapsVersion(community.slug)])
    if (!available) return Response.json({ ok: true, available: false, eruvim: [] })
    const now = new Date()
    const place = { latitude: community.mapCenter.lat, longitude: community.mapCenter.lng, timezone: community.timezone }
    const candles = await candlesToday(place, now)
    const read = await refreshStale(eruvim, { now, timezone: community.timezone, candles, save: (id, r) => saveStatusRead(community.slug, id, r) })
    // Why a read failed is the admin's to see (the Watches tab); a visitor's
    // page needs only that it did, and when (statusErrorAt).
    const eruvimForVisitors = read.map(({ statusError: _why, ...e }) => e)
    return Response.json({ ok: true, available: true, timezone: community.timezone, candles, eruvim: eruvimForVisitors, mapsVersion }, { headers: { 'Cache-Control': CACHE_CONTROL } })
  } catch (err) {
    reportServerError('[eruv] GET failed:', err)
    return Response.json({ ok: false, eruvim: [] }, { status: 502 })
  }
}
