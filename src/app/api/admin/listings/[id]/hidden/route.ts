import { reportServerError } from '@/lib/serverError'
import type { NextRequest } from 'next/server'
import { adminWrite } from '@/lib/adminRoute'
import { getResourceRowById, setResourceHidden } from '@/lib/resourceStore'
import { arrivesNow } from '@/lib/changesStore'

// PUT /api/admin/listings/:id/hidden — the On the site switch on a place's
// admin page (Dec 8, boards S1–S2): `{ hidden: true }` takes it off every
// public page, `false` puts it back. It saves at once (a place's page has
// no Save) and is not archiving: the place stays 'approved', its watches
// keep reading it and an admin edits it as before (hiddenPlaces.ts).
//
// What changed says nothing either way, except for a place hidden right
// after it was added: switching that on is its arrival (arrivesNow).
// adminWrite clears the public site's cached copy.
export const PUT = adminWrite(async (request: NextRequest, { community }, ctx: RouteContext<'/api/admin/listings/[id]/hidden'>) => {
  const { id } = await ctx.params
  const body = (await request.json().catch(() => null)) as { hidden?: unknown } | null
  if (typeof body?.hidden !== 'boolean') return Response.json({ ok: false, errors: ['Say whether it’s hidden.'] }, { status: 400 })

  try {
    const before = await getResourceRowById(id, community.slug)
    const resource = before?.status === 'approved' ? await setResourceHidden(id, community.slug, body.hidden) : null
    if (!before || !resource) return Response.json({ ok: false, errors: ['That place isn’t on the site.'] }, { status: 404 })
    if (!body.hidden && before.hidden_at) await arrivesNow(community.slug, id, before.hidden_at)
    return Response.json({ ok: true, hidden: !!resource.hidden_at })
  } catch (err) {
    reportServerError('[admin/listings/:id/hidden] PUT failed:', err)
    return Response.json({ ok: false, errors: ['Could not switch the place.'] }, { status: 502 })
  }
})
