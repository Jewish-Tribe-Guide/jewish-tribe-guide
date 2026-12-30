import { getAdminClient } from './supabase/admin'
import { isHidden } from './hiddenPlaces'
import { listingSlug } from './listingSlug'
import { routes } from './routes'

// ─────────────────────────────────────────────────────────────────────────────
// A listing's link from before it had a friendly one: /philly/grocery/<uuid>.
// Every link the site builds now is /philly/grocery/goldi-a1b2c3, so a bare
// id only arrives from an old shared link or email. It goes to the friendly
// link by a 308 from the proxy, before any render.
//
// Not from the page (Nov 18): a bare id isn't among the prerendered
// listings, so the page renders it on demand, and Next 16.3's on-demand
// prerender writes a redirect's Location twice. The first request for a
// bare id got `Location: /a, /a` as one header, which the browser followed
// to `/a,%20/a`, a 404; later ones got two identical headers. The proxy
// answers with one.
// ─────────────────────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type BareListingLink = { community: string; category: string; id: string }

/** `/<community>/<category>/<uuid>`, or null for anything else. */
export function parseBareListingLink(pathname: string): BareListingLink | null {
  const parts = pathname.split('/')
  if (parts.length !== 4 || parts[0] !== '') return null
  const [, community, category, id] = parts
  if (!community || !category || !UUID.test(id)) return null
  return { community, category, id }
}

/** The listing's friendly path, when that id is an approved listing, not hidden, in that
 *  community and category; null otherwise (the page then 404s as before). */
export async function friendlyListingPath(link: BareListingLink): Promise<string | null> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .select('*')
    .eq('id', link.id)
    .eq('community_id', link.community)
    .eq('category', link.category)
    .eq('status', 'approved')
    .maybeSingle()
  if (error || !data || isHidden(data as { hidden_at?: string | null })) return null
  return routes.listing(link.community, link.category, listingSlug(data as { id: string; name: string }))
}

// ─────────────────────────────────────────────────────────────────────────────
// A place's older address: /philly/grocery?item=<id>, its id on its
// category's address. From Sep to Dec 30 that is what a row tapped in a
// category's list wrote, so it is what was shared, saved and bookmarked for
// a place opened that way, beside the place's own address. A place has one
// address now, its own, and this goes there by the same 308.
// ─────────────────────────────────────────────────────────────────────────────

/** `/<community>/<category>?item=<id>`, or null for anything else. */
export function parseOldPlaceLink(pathname: string, search: URLSearchParams): BareListingLink | null {
  const id = search.get('item')
  const parts = pathname.split('/')
  if (!id || parts.length !== 3 || parts[0] !== '') return null
  const [, community, category] = parts
  if (!community || !category) return null
  return { community, category, id }
}

/** Where an older address goes: the place's own, when the id is an
 *  approved place of that category, not hidden (an id from before the
 *  place was a listing, which it keeps as `legacyId`, counts). Null when
 *  it isn't found here: the page then answers, and sends the visitor on
 *  itself (FindResourcesConnected), knowing its category by more than the
 *  address's word for it (`/philly/eruv` is the Eruv page's short address).
 *  The rest of the address's search (`?match=`, `?form=edit`) goes along. */
export async function oldPlaceLinkTarget(link: BareListingLink, search: URLSearchParams): Promise<string | null> {
  const path = UUID.test(link.id) ? await friendlyListingPath(link) : await legacyListingPath(link)
  return path ? withRestOfSearch(path, search) : null
}

/** `path` with the address's search, less the `item` that named the place. */
export function withRestOfSearch(path: string, search: URLSearchParams): string {
  const rest = new URLSearchParams(search)
  rest.delete('item')
  const qs = rest.toString()
  return `${path}${qs ? `?${qs}` : ''}`
}

async function legacyListingPath(link: BareListingLink): Promise<string | null> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .select('*')
    .eq('community_id', link.community)
    .eq('category', link.category)
    .eq('status', 'approved')
    .eq('details->>legacyId', link.id)
    .limit(1)
  const row = data?.[0]
  if (error || !row || isHidden(row as { hidden_at?: string | null })) return null
  return routes.listing(link.community, link.category, listingSlug(row as { id: string; name: string }))
}
