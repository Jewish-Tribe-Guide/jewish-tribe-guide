import { reportServerError } from '@/lib/serverError'
import { adminRead } from '@/lib/adminRoute'
import { listWatches } from '@/lib/watchStore'
import { loadListings } from '@/lib/listingReads'
import { newsletterLines } from '@/lib/nightKinds'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCategories } from '@/lib/categoryStore'
import { senderCards } from '@/lib/newsletterSenders'
import { needNewsletter, newsletterOffers } from '@/lib/newsletterOffer'
import { listLookRows } from '@/lib/lookAgainStore'
import { communityInboundAddress } from '@/lib/inboundEmail'

// GET /api/admin/watches/newsletters — the shuls' and eruvs' emails the
// site reads, each with its sender and the place it's linked to. A place's
// own page reads it for an email waiting to be linked (useWeekEmails.ts).
// The page that also set up the guide's Gmail script went on Nov 29.
// `senders`: each new newsletter waiting for an admin to say whose it is,
// To do's card for it (boards N1–N3, newsletterSenders.ts), and with them
// `places`, the listings its picker offers.
// `offers`: places with a newsletter to sign up for, or signed up for
// and never come (newsletterOffer.ts), and
// `signUpWith`, the community's address to do it with.
//
// Adding a newsletter, linking a sender to its shul or skipping one is
// POST /api/admin/watches, as from a place's own page.
export const GET = adminRead(async (_request: Request, { community }) => {
  try {
    const [{ watches }, info, listings, categories, looks] = await Promise.all([
      listWatches(community.slug),
      loadListings([community.slug]),
      listApprovedResources(community.slug, { withHidden: true }),
      listCategories(community.slug),
      listLookRows(community.slug),
    ])
    const labelOf = new Map(categories.map((c) => [c.id, c.label]))
    const places = listings.map((l) => ({
      id: l.id,
      name: l.name,
      category: labelOf.get(l.category) ?? l.category,
      website: typeof l.website === 'string' ? l.website : null,
    }))
    const senders = senderCards(watches, places)
    // The places to pick from, by name, only when a card needs them.
    const pick = senders.length ? { places: places.map(({ id, name, category }) => ({ id, name, category })).sort((a, b) => a.name.localeCompare(b.name)) } : {}
    const signUpWith = communityInboundAddress(community.slug)
    const now = new Date().toISOString()
    const offers = signUpWith ? newsletterOffers(needNewsletter(listings as never[], categories, watches, now.slice(0, 10)), looks.rows, { now, watches, places }) : []
    return Response.json(
      { ok: true, newsletters: newsletterLines(watches, info), senders, ...pick, offers, signUpWith },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    reportServerError('[admin/watches/newsletters] GET failed:', err)
    return Response.json({ ok: false, errors: ['Could not load the newsletters.'] }, { status: 502 })
  }
})
