import { reportServerError } from '@/lib/serverError'
import { adminRead, adminWrite, unchanged } from '@/lib/adminRoute'
import { isFoundForSetup } from '@/lib/citySetup'
import { markCategoriesChosen } from '@/lib/citySetupStore'
import { choosePage, listPageChoices } from '@/lib/communityPages'
import { listPendingSubmissions } from '@/lib/submissionStore'

// /api/admin/setup/categories — Choose your categories (board W2): the
// ready-made ones, each on or off (communityPages.ts).
//
// GET: them all. POST { id, on }: one switched. POST { done: true }: chosen,
// which ticks the step.

export const GET = adminRead(async (_request: Request, { community }) => {
  try {
    const [choices, waiting] = await Promise.all([listPageChoices(community.slug), listPendingSubmissions(community.slug)])
    const found = waiting.filter(isFoundForSetup).map((s) => (s.payload as { category?: string }).category)
    return Response.json({ ok: true, choices: choices.map((c) => ({ ...c, found: found.filter((id) => id === c.id).length })) })
  } catch (err) {
    reportServerError('[admin/setup/categories] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the categories.'] }, { status: 502 })
  }
})

export const POST = adminWrite(async (request: Request, { community }) => {
  const body = (await request.json().catch(() => null)) as { id?: unknown; on?: unknown; done?: unknown } | null
  try {
    if (body?.done === true) {
      await markCategoriesChosen(community.slug)
      return unchanged(Response.json({ ok: true }))
    }
    if (typeof body?.id !== 'string' || typeof body.on !== 'boolean') return Response.json({ ok: false, errors: ['Which category, on or off?'] }, { status: 400 })
    if (!(await choosePage(community.slug, body.id, body.on))) return Response.json({ ok: false, errors: ['There is no such category.'] }, { status: 404 })
    return Response.json({ ok: true })
  } catch (err) {
    reportServerError('[admin/setup/categories] POST failed:', err)
    return Response.json({ ok: false, errors: ['Could not save that.'] }, { status: 502 })
  }
})
