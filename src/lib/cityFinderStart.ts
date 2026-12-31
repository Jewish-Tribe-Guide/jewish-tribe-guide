import { canAskGoogle } from './googlePlaces'
import { reportServerError } from './serverError'

// Starting a stretch of a new community's finder (cityFinder.ts): a call of
// its own to this same site, so it has its own five minutes, as the morning
// watches start each community's run. Server-only.

/** How long the call has to say it started. */
const START_WAIT_MS = 30_000

/** What the site sends when it calls itself. */
export function siteCallHeaders(): Record<string, string> {
  const headers: Record<string, string> = {}
  if (process.env.CRON_SECRET) headers.authorization = `Bearer ${process.env.CRON_SECRET}`
  // Set by Vercel when its deployment protection lets automation through.
  if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  return headers
}

/** Whether the readers a finder needs are set up here: not in the tests. */
export const canFind = () => canAskGoogle() && !!process.env.OPENAI_API_KEY

export async function startFinding(origin: string, community: string): Promise<boolean> {
  if (!canFind()) return false
  const url = new URL('/api/cron/find-places', origin)
  url.searchParams.set('community', community)
  try {
    const res = await fetch(url, { method: 'POST', headers: siteCallHeaders(), cache: 'no-store', signal: AbortSignal.timeout(START_WAIT_MS) })
    if (!res.ok) reportServerError(`[find-places] ${community}’s next stretch didn’t start: ${res.status}`)
    return res.ok
  } catch (err) {
    reportServerError(`[find-places] ${community}’s next stretch didn’t start:`, err)
    return false
  }
}
