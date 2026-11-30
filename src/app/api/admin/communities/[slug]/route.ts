import { reportServerError } from '@/lib/serverError'
import type { NextRequest } from 'next/server'
import { siteAdminWrite } from '@/lib/adminRoute'
import {
  addCommunityAdminEmail,
  deleteCommunity,
  getCommunityAdminEmails,
  getCommunityNotifyPreferenceLists,
  getCommunityPreviewToken,
  removeCommunityAdminEmail,
  setCommunityEmailLists,
  setCommunityVisibility,
} from '@/lib/communityStore'
import { NeedsAnAdminError } from '@/lib/needsAnAdmin'

function asEmailList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((e): e is string => typeof e === 'string' && e.trim().length > 0).map((e) => e.trim())
}

// PATCH /api/admin/communities/:slug
//   body: { visible?, adminEmails?, addAdminEmail?, removeAdminEmail? }
// Any subset — publishes/unpublishes (see the visibility migration's own
// comment), and/or updates the admin login allowlist wholesale (adminEmails)
// or one address at a time (addAdminEmail/removeAdminEmail — what the
// superadmin console's per-community admin roster actually uses;
// adminEmails' full replace stays for anything else that wants it).
// Superadmin only, same as everything else in this file.
//
// Publishing/unpublishing changes the public switcher and sitemap
// immediately, so siteAdminWrite throws the public cache away after it. The
// email lists aren't public content, but invalidating on every save is cheap
// and keeps one code path instead of two.
export const PATCH = siteAdminWrite(async (request: NextRequest, _admin, ctx: RouteContext<'/api/admin/communities/[slug]'>) => {
  const { slug } = await ctx.params

  let body: {
    visible?: unknown
    adminEmails?: unknown
    addAdminEmail?: unknown
    removeAdminEmail?: unknown
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ ok: false, errors: ['Invalid request body.'] }, { status: 400 })
  }

  const hasVisible = body.visible !== undefined
  if (hasVisible && typeof body.visible !== 'boolean') {
    return Response.json({ ok: false, errors: ['"visible" must be a boolean.'] }, { status: 400 })
  }
  const adminEmails = asEmailList(body.adminEmails)
  const hasAddAdmin = body.addAdminEmail !== undefined
  if (hasAddAdmin && (typeof body.addAdminEmail !== 'string' || !body.addAdminEmail.trim())) {
    return Response.json({ ok: false, errors: ['"addAdminEmail" must be a non-empty string.'] }, { status: 400 })
  }
  const hasRemoveAdmin = body.removeAdminEmail !== undefined
  if (hasRemoveAdmin && (typeof body.removeAdminEmail !== 'string' || !body.removeAdminEmail.trim())) {
    return Response.json({ ok: false, errors: ['"removeAdminEmail" must be a non-empty string.'] }, { status: 400 })
  }
  if (!hasVisible && adminEmails === undefined && !hasAddAdmin && !hasRemoveAdmin) {
    return Response.json({ ok: false, errors: ['Nothing to update.'] }, { status: 400 })
  }

  try {
    let community = null
    let previewToken: string | null = null
    if (hasVisible) {
      const result = await setCommunityVisibility(slug, body.visible as boolean)
      community = result.community
      previewToken = result.previewToken
    }
    if (adminEmails !== undefined) {
      community = await setCommunityEmailLists(slug, { adminEmails })
    }
    if (hasAddAdmin) await addCommunityAdminEmail(slug, body.addAdminEmail as string)
    if (hasRemoveAdmin) await removeCommunityAdminEmail(slug, body.removeAdminEmail as string)

    // adminEmails/notifyMutedEmails/notifyReviewEmails/previewToken ride
    // along here (superadmin-only route) so the client can sync its state
    // right away regardless of which fields this call actually touched —
    // unpublishing rotates the token, for instance, so re-reading it beats
    // trusting whatever the client already had.
    const [freshAdminEmails, freshNotifyPreferenceLists, freshPreviewToken] = await Promise.all([
      getCommunityAdminEmails(slug),
      getCommunityNotifyPreferenceLists(slug),
      previewToken === null ? getCommunityPreviewToken(slug) : Promise.resolve(previewToken),
    ])
    return Response.json({
      ok: true,
      community: {
        ...community,
        adminEmails: freshAdminEmails,
        notifyMutedEmails: freshNotifyPreferenceLists.notifyMutedEmails,
        notifyReviewEmails: freshNotifyPreferenceLists.notifyReviewEmails,
        previewToken: freshPreviewToken,
      },
    })
  } catch (err) {
    if (err instanceof NeedsAnAdminError) return Response.json({ ok: false, errors: [err.message] }, { status: 400 })
    reportServerError('[admin/communities/:slug] PATCH failed:', err)
    const message = err instanceof Error ? err.message : 'Could not update the community.'
    return Response.json({ ok: false, errors: [message] }, { status: 502 })
  }
})

// DELETE /api/admin/communities/:slug  body: { confirmSlug: string }
// Permanently deletes a community and everything in it. Superadmin only —
// same as creating one (see /api/admin/communities/route.ts's own note on
// what that means now).
//
// On top of the auth check, `confirmSlug` must equal the URL's own
// `:slug` — the client's "retype the community's slug" confirmation step
// round-tripped back here, so a delete can't go through on a stale UI state
// or a bare curl call that only got the URL right. deleteCommunity itself
// refuses the default community and the last one left.
//
// This works on the live site too (Oct 29, the user asked for it). It used
// to be refused there outright; the retyped slug and superadmin-only are
// what stand in for that now.
//
// The community's own directory (and, for everyone else, the communities
// list) is public content, so siteAdminWrite drops the cache after it.
export const DELETE = siteAdminWrite(async (request: NextRequest, _admin, ctx: RouteContext<'/api/admin/communities/[slug]'>) => {
  const { slug } = await ctx.params

  let body: { confirmSlug?: string }
  try {
    body = (await request.json()) as { confirmSlug?: string }
  } catch {
    return Response.json({ ok: false, errors: ['Invalid request body.'] }, { status: 400 })
  }
  if (body.confirmSlug !== slug) {
    return Response.json({ ok: false, errors: ['Confirmation did not match.'] }, { status: 400 })
  }

  try {
    await deleteCommunity(slug)
    return Response.json({ ok: true })
  } catch (err) {
    reportServerError('[admin/communities/:slug] DELETE failed:', err)
    const message = err instanceof Error ? err.message : 'Could not delete community.'
    return Response.json({ ok: false, errors: [message] }, { status: 502 })
  }
})
