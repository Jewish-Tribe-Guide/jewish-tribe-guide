import { notFound } from 'next/navigation'
import { knownParams } from '@/lib/knownCommunity'
import type { Metadata } from 'next'
import { listCategories } from '@/lib/categoryStore'
import { listPublishedForms } from '@/lib/formStore'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCommunities } from '@/lib/communityStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import { FIXED_VIEW_KINDS, SHORT_ADDRESSES, routes } from '@/lib/routes'
import { siteUrl } from '@/lib/siteUrl'
import { buildJsonLdScript } from '@/lib/jsonLdScript'
import { buildCategoryJsonLd } from '@/lib/structuredData'

// ─────────────────────────────────────────────────────────────────────────────
// One slug under a community is either a category directory or a guided form.
//
// They already shared a namespace before this — the mobile tab bar resolved a
// tab target by looking for a category first and falling back to a form — so
// giving them one route rather than two matches how the app already thought
// about them, and keeps the URLs flat (/philly/grocery, not /philly/c/grocery).
// RESERVED_SLUGS stops a category ever being created with a name that would
// shadow one of the fixed screens.
//
// Resolved on the server so an unknown slug 404s properly. The old client-only
// version had no way to do that: an unrecognized view rendered an empty state
// with a 200, which is what search engines and link previews saw too.
// ─────────────────────────────────────────────────────────────────────────────

import { resolveSlug } from './resolveSlug'

export async function generateMetadata(props: PageProps<'/[community]/[slug]'>): Promise<Metadata> {
  const { community, slug } = await knownParams(props.params)
  const communities = await listCommunities()
  const site = communities.find((c) => c.slug === community)
  const resolved = await resolveSlug(community, slug)
  if (!resolved || !site) return {}

  // The site name comes from the admin-edited settings, the same source the
  // header and the community layout's metadata use — reading it off the
  // community row instead would put a different name in the tab than on the
  // page. The row is the fallback for a settings table not yet migrated.
  const settings = await getSiteSettings(community).catch(() => SITE_SETTINGS_DEFAULTS)
  const siteName = settings.name || site.name

  // "Grocery Stores · Philly Jewish Guide" — the category first, because that's
  // what the link is about and what a preview card shows first.
  const title = `${resolved.label} · ${siteName}`
  const description = resolved.description || `${resolved.label} in ${site.region}.`

  return {
    title,
    description,
    // Self-referencing canonical — see [community]/page.tsx's comment.
    alternates: { canonical: `${siteUrl()}${routes.slug(community, resolved.kind === 'category' ? resolved.id : slug)}` },
    openGraph: { title, description, siteName, type: 'website' },
    twitter: { card: 'summary', title, description },
  }
}

/** Every category and form, for every community.
 *
 *  Without this, `params` here is request-time data, which blocks the route
 *  from producing a static shell — and since the community layout wraps the
 *  page, that held back the header and chrome too. With it, each directory is a
 *  real prerendered page: the fastest thing to serve and the thing a crawler
 *  can actually index, which is most of the point of giving these URLs at all.
 *
 *  A slug that isn't listed here still works — it's rendered on demand and
 *  404s if it resolves to nothing. */
export async function generateStaticParams() {
  const communities = await listCommunities().catch(() => [])

  const params = await Promise.all(
    communities.map(async (community) => {
      const [categories, forms] = await Promise.all([
        listCategories(community.slug).catch(() => []),
        listPublishedForms(community.slug).catch(() => []),
      ])
      // The fixed views' own slugs, not the id of the category that gates
      // them — that category's id is whatever the admin's label slugified to
      // (e.g. `eruv-information`), and isn't a real route on its own.
      const fixedViewSlugs = [
        ...Object.entries(FIXED_VIEW_KINDS).filter(([, kind]) => categories.some((c) => c.kind === kind)).map(([slug]) => slug),
        ...Object.entries(SHORT_ADDRESSES).filter(([, find]) => find(categories)).map(([slug]) => slug),
      ]
      return [...categories.map((c) => c.id), ...forms.map((f) => f.id), ...fixedViewSlugs].map((slug) => ({
        community: community.slug,
        slug,
      }))
    }),
  )

  return params.flat()
}

// Waits for the server on purpose, as every community screen but About
// does: see `instant` in [community]/layout.tsx.
export const instant = false

export default async function SlugPage(props: PageProps<'/[community]/[slug]'>) {
  const { community, slug } = await knownParams(props.params)
  const resolved = await resolveSlug(community, slug)
  if (!resolved) notFound()

  // The screen itself is the layout's (layout.tsx), which a place's own
  // page shares. This page adds only what is the category's alone: its
  // ItemList of its listings' own URLs, plus the breadcrumb (see
  // structuredData.ts). Skipped for a form or fixed view, when the
  // listings failed to load (null, not "empty"), and for an empty category.
  if (resolved.kind !== 'category') return null
  const listings = await listApprovedResources(community, { category: resolved.id }).catch(() => null)
  if (!listings || listings.length === 0) return null
  const communities = await listCommunities().catch(() => [])
  const settings = await getSiteSettings(community).catch(() => SITE_SETTINGS_DEFAULTS)
  const siteName = settings.name || communities.find((c) => c.slug === community)?.name || community
  const jsonLdScript = buildJsonLdScript(
    buildCategoryJsonLd({
      category: { id: resolved.id, pluralLabel: resolved.label },
      listings,
      community,
      siteName,
      base: siteUrl(),
    }),
  )
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript }} />
}
