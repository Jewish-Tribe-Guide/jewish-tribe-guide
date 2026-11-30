import { reportServerError } from '@/lib/serverError'
import { adminRead } from '@/lib/adminRoute'
import { listWatches } from '@/lib/watchStore'
import { loadListings } from '@/lib/listingReads'
import { newsletterLines } from '@/lib/nightKinds'

// GET /api/admin/watches/newsletters — the shuls' and eruvs' emails the
// site reads, each with its sender and the place it's linked to. A place's
// own page reads it for an email waiting to be linked (useWeekEmails.ts).
// The page that also set up the guide's Gmail script went on Nov 29.
//
// Adding a newsletter, linking a sender to its shul or skipping one is
// POST /api/admin/watches, as from a place's own page.
export const GET = adminRead(async (_request: Request, { community }) => {
  try {
    const [{ watches }, info] = await Promise.all([listWatches(community.slug), loadListings([community.slug])])
    return Response.json({ ok: true, newsletters: newsletterLines(watches, info) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    reportServerError('[admin/watches/newsletters] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the newsletters.'] }, { status: 502 })
  }
})
