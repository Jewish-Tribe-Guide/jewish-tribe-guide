// POST /api/cron/find-places?community=<slug>
//
// A stretch of a new community's finder (cityFinder.ts), worked after the
// answer: its shuls, its certifiers' lists, its mikvahs and hospitals, each
// a draft waiting in Add places. Started when the community is made
// (api/admin/communities), and each stretch starts the next until it is
// through. One cut off is taken up again by the morning run (cron/watches)
// or by an admin opening Add places. Not on a schedule of its own.
//
// Auth: as the cron routes (cronAuth.ts); the calls that start it send the
// secret.

import { after, NextRequest, NextResponse } from 'next/server'
import { findStretch } from '@/lib/cityFinder'
import { startFinding } from '@/lib/cityFinderStart'
import { cronAuthorized } from '@/lib/cronAuth'
import { revalidatePublicContent } from '@/lib/revalidateContent'
import { reportServerError } from '@/lib/serverError'

export const maxDuration = 300

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  const community = req.nextUrl.searchParams.get('community')
  if (!community) return NextResponse.json({ ok: false, error: 'Which community?' }, { status: 400 })
  const started = Date.now()
  after(async () => {
    try {
      const { more } = await findStretch(community, started, () => revalidatePublicContent({ communities: [community] }))
      if (more) await startFinding(req.nextUrl.origin, community)
    } catch (err) {
      reportServerError(`[find-places] ${community}’s stretch failed:`, err)
    }
  })
  return NextResponse.json({ ok: true, community, started: true }, { status: 202 })
}
