import { reportServerError } from '@/lib/serverError'
import { adminRead } from '@/lib/adminRoute'
import { getWatch } from '@/lib/watchStore'
import { UUID } from '@/lib/itemMarkRoutes'
import { isNewsletterWatch, isIgnoredSender } from '@/lib/newsletter'
import { senderLatestEmail } from '@/lib/senderEmailRead'

// GET /api/admin/watches/newsletters/email?watch=<id> — a new newsletter's
// latest email, for its To do card's "Open the email" (board N1): its
// subject, who sent it, when, and its words. Admin only.
export const GET = adminRead(async (request: Request, { community }) => {
  const id = new URL(request.url).searchParams.get('watch') ?? ''
  if (!UUID.test(id)) return Response.json({ ok: false, errors: ['Invalid request.'] }, { status: 400 })
  try {
    const watch = await getWatch(community.slug, id)
    if (!watch || !(isNewsletterWatch(watch) || isIgnoredSender(watch))) return Response.json({ ok: false, errors: ['No such newsletter.'] }, { status: 404 })
    const email = await senderLatestEmail(community.slug, watch)
    if (!email) return Response.json({ ok: true, email: null }, { headers: { 'Cache-Control': 'no-store' } })
    const { subject, from, date, text } = email
    return Response.json({ ok: true, email: { subject, from, date, text: text.slice(0, 20_000) } }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    reportServerError('[admin/watches/newsletters/email] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not open the email.'] }, { status: 502 })
  }
})
