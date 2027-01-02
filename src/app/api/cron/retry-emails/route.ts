// GET|POST /api/cron/retry-emails
//
// Every hour (vercel.json): newsletters that came and weren't read, read
// again (emailRetryRun.ts). Most hours there are none, and it ends at once.
//
// Auth: as sync-hours (cronAuth.ts).

import { NextRequest, NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/cronAuth'
import { retryUnreadEmails } from '@/lib/emailRetryRun'
import { reportServerError } from '@/lib/serverError'

export const maxDuration = 300

async function handle(req: NextRequest): Promise<NextResponse> {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  try {
    const run = await retryUnreadEmails()
    if (run.read || run.failed || run.left) console.log(`[retry-emails] read ${run.read}, failed ${run.failed}, left ${run.left}`)
    return NextResponse.json({ ok: true, ...run })
  } catch (err) {
    reportServerError('[retry-emails] failed:', err)
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}

export const GET = handle
export const POST = handle
