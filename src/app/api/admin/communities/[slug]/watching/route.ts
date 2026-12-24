import type { NextRequest } from 'next/server'
import { siteAdminRead } from '@/lib/adminRoute'
import { resolveCommunity } from '@/lib/communityStore'
import { communityWatching, setWatching } from '@/lib/jobSwitch'
import { reportServerError } from '@/lib/serverError'

// /api/admin/communities/:slug/watching — a community's watches on or off,
// for the site owner alone (the user, Dec 24: a community's admin doesn't
// control them). Each is a stop for one that's misbehaving or costing too
// much; a watch is on unless it's turned off here.
//
// GET  → { watching: [{ id, name, on }] }
// POST { id, on } → the same list, after.
//
// siteAdminRead for both: turning a watch off changes what's read tonight,
// and nothing a visitor's page shows now.

type Ctx = { params: Promise<{ slug: string }> }

async function slugOf(ctx: Ctx): Promise<string | null> {
  const { slug } = await ctx.params
  const community = await resolveCommunity(slug)
  return community.slug === slug ? slug : null
}

export const GET = siteAdminRead(async (_request: NextRequest, _admin, ctx: Ctx) => {
  const slug = await slugOf(ctx)
  if (!slug) return Response.json({ ok: false, errors: ['No such community.'] }, { status: 404 })
  try {
    return Response.json({ ok: true, watching: await communityWatching(slug) })
  } catch (err) {
    reportServerError('[communities/watching] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load its watches.'] }, { status: 502 })
  }
})

export const POST = siteAdminRead(async (request: NextRequest, _admin, ctx: Ctx) => {
  const slug = await slugOf(ctx)
  if (!slug) return Response.json({ ok: false, errors: ['No such community.'] }, { status: 404 })
  const body = (await request.json().catch(() => null)) as { id?: unknown; on?: unknown } | null
  if (typeof body?.id !== 'string' || typeof body.on !== 'boolean') return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
  try {
    if (!(await setWatching(slug, body.id, body.on))) return Response.json({ ok: false, errors: ['No such watch.'] }, { status: 400 })
    return Response.json({ ok: true, watching: await communityWatching(slug) })
  } catch (err) {
    reportServerError('[communities/watching] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not change it.'] }, { status: 502 })
  }
})
