import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { knownParams } from '@/lib/knownCommunity'
import type { Metadata } from 'next'
import { listCategories } from '@/lib/categoryStore'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCommunities } from '@/lib/communityStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import { listingSlug, resolveListing } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { holdsListings } from '@/lib/categories'
import { siteUrl } from '@/lib/siteUrl'
import { buildJsonLdScript } from '@/lib/jsonLdScript'
import { buildListingJsonLd } from '@/lib/structuredData'
import { placePreview, previewPhoto } from '@/lib/placePreview'

// ─────────────────────────────────────────────────────────────────────────────
// One listing's own URL — /philly/grocery/goldi-a1b2c3 — the link worth
// sending a friend rather than "go to Philly, tap Grocery, scroll to Goldi".
//
// Only a real listing category has these (a form has no listings, and the
// fixed views — hospitals/eruv/zmanim — aren't per-listing either), so this
// 404s for anything [slug]/page.tsx would resolve to a form or a fixed view.
// It reuses that same category lookup rather than duplicating it, then
// additionally resolves the id segment against the category's own listings —
// see resolveListing, which tries the friendly slug first and falls back to
// a bare id so a link built before slugs existed still works.
//
// generateStaticParams below, same as [slug]/page.tsx one level up, isn't
// just an optimization here — the shared root layout (SiteChrome, wrapping
// locationContext/pinnedContext/droppedPinsContext etc.) reads dynamic state
// outside any Suspense boundary this route controls. With Cache Components,
// a dynamic segment that resolves NO params at build time makes Next try to
// prerender a paramless fallback shell for it, and that shell build is what
// trips on the layout's dynamic reads — "Uncached data was accessed outside
// of <Suspense>". Handing Next every real (community, slug, id) triple up
// front sidesteps that fallback path entirely: every listing is prerendered
// against context that already has real params, exactly like every category
// page already is. A listing created after the last build (or approved by an
// admin) still resolves — dynamicParams defaults to true — it just isn't
// prerendered ahead of time until the next build picks it up.
// ─────────────────────────────────────────────────────────────────────────────

async function resolve(community: string, slug: string, id: string) {
  const categories = await listCategories(community).catch(() => [])
  // The Eruv page's eruvs too (Nov 30): each is a listing, its own address
  // the Eruv page opened on it.
  const category = categories.find((c) => c.id === slug && holdsListings(c))
  if (!category) return null

  const listings = await listApprovedResources(community, { category: slug }).catch(() => null)
  if (!listings) return null

  const item = resolveListing(listings, id)
  if (!item) return null

  return { category, listings, item }
}

export async function generateMetadata(
  props: PageProps<'/[community]/[slug]/[id]'>,
): Promise<Metadata> {
  const { community, slug, id } = await knownParams(props.params)
  const communities = await listCommunities()
  const site = communities.find((c) => c.slug === community)
  const resolved = await resolve(community, slug, id)
  if (!resolved || !site) return {}

  const settings = await getSiteSettings(community).catch(() => SITE_SETTINGS_DEFAULTS)
  const siteName = settings.name || site.name

  // "Goldi · Grocery Stores · Philly Jewish Guide" — the listing first, since
  // that's what the link is actually about.
  const title = `${resolved.item.name} · ${resolved.category.pluralLabel} · ${siteName}`
  // The answer, not only the address (job 18): a shul's usual times, a
  // place's hours, what its row shows. See placePreview.ts.
  const description = placePreview(resolved.item, resolved.category) || `${resolved.category.pluralLabel} in ${site.region}.`
  const photo = previewPhoto(resolved.item)

  return {
    title,
    description,
    // Self-referencing canonical, always the friendly-slug form — see
    // [community]/page.tsx's comment. Matters more here than anywhere else:
    // resolveListing() also accepts a bare id (a link built before slugs
    // existed, or from ResourceMap.tsx's "View listing" action), so the same
    // listing is genuinely reachable at two URLs. This is what tells Google
    // which one is authoritative instead of leaving it to guess.
    alternates: {
      canonical: `${siteUrl()}${routes.listing(community, slug, listingSlug(resolved.item))}`,
    },
    openGraph: { title, description, siteName, type: 'website', ...(photo && { images: [{ url: photo, alt: resolved.item.name }] }) },
    twitter: { card: 'summary', title, description, ...(photo && { images: [photo] }) },
  }
}

export async function generateStaticParams() {
  const communities = await listCommunities().catch(() => [])

  const params = await Promise.all(
    communities.map(async (community) => {
      const categories = await listCategories(community.slug).catch(() => [])
      const listingCategories = categories.filter((c) => c.kind === 'listing')

      const perCategory = await Promise.all(
        listingCategories.map(async (category) => {
          const listings = await listApprovedResources(community.slug, { category: category.id }).catch(() => [])
          return listings.map((item) => ({
            community: community.slug,
            slug: category.id,
            id: listingSlug(item),
          }))
        }),
      )
      return perCategory.flat()
    }),
  )

  return params.flat()
}

// A navigation here is instant, unlike the other community screens (see
// `instant` in [community]/layout.tsx): a place is opened from its
// category's list, whose screen (the layout this page shares with it)
// already holds every place and draws the one the address names. So this
// page reads its address only inside a boundary, with nothing to show in
// its place while it does, and a tap on a row is drawn at once, without
// waiting on the server (measured Dec 30: with the server held back half a
// second, 0.6s to the place while this page read its address first).
// src/test/instantNavigation.test.ts keeps it so.
export default function ListingPage(props: PageProps<'/[community]/[slug]/[id]'>) {
  return (
    <Suspense fallback={null}>
      <PlaceData params={props.params} />
    </Suspense>
  )
}

/** What is this page's alone: its 404, and the place's facts for a search
 *  engine. */
async function PlaceData({ params }: Pick<PageProps<'/[community]/[slug]/[id]'>, 'params'>) {
  const { community, slug, id } = await knownParams(params)
  const resolved = await resolve(community, slug, id)
  if (!resolved) notFound()
  // A bare id (an older link) is sent to the friendly one by the proxy
  // (bareListingLink.ts), before this renders. Not from here: Next's
  // on-demand prerender wrote a redirect's Location twice, and the first
  // visitor's browser followed both as one address to a 404 (Nov 18). This
  // still renders one if the proxy's lookup failed.

  const communities = await listCommunities().catch(() => [])
  const settings = await getSiteSettings(community).catch(() => SITE_SETTINGS_DEFAULTS)
  const siteName = settings.name || communities.find((c) => c.slug === community)?.name || community

  // The same facts the page shows, as schema.org — see structuredData.ts.
  const jsonLd = buildListingJsonLd({
    item: resolved.item,
    category: resolved.category,
    community,
    siteName,
    base: siteUrl(),
  })

  // The place itself is drawn by the category's screen, in the layout this
  // page shares with its category (../layout.tsx), which reads the place
  // from the address. This page is the place's title, its 404 and this.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildJsonLdScript(jsonLd) }} />
}
