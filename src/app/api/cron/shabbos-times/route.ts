// GET|POST /api/cron/shabbos-times
//
// Every hour on Fridays and Saturdays UTC (vercel.json): the shul pages
// still without this Shabbos, read again from noon until an hour before
// candle lighting where each community is (shabbosRereadRun.ts). Outside
// those hours a community's call ends at once; Saturday UTC is there for a
// community west of New York, whose Friday afternoon runs past midnight UTC.
// What one files is emailed to the admins at once.
//
// Auth: as sync-hours (cronAuth.ts).

import { NextRequest, NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/cronAuth'
import { rereadAllForShabbos } from '@/lib/shabbosRereadRun'
import { reportServerError } from '@/lib/serverError'

export const maxDuration = 300

async function handle(req: NextRequest): Promise<NextResponse> {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  try {
    const communities = await rereadAllForShabbos()
    for (const c of communities) if (c.ran) console.log(`[shabbos-times] ${c.community}: read ${c.read}, filed ${c.filed}, emailed ${c.emailed}, left ${c.left}${c.failed.length ? `, failed ${c.failed.join(' ')}` : ''}`)
    return NextResponse.json({ ok: true, communities })
  } catch (err) {
    reportServerError('[shabbos-times] failed:', err)
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}

export const GET = handle
export const POST = handle
