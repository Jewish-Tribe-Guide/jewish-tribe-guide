import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { listCommunities } from '@/lib/communityStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { SITE_SETTINGS_DEFAULTS, shareDescription } from '@/lib/siteSettings'
import { CommunityProvider } from '@/lib/communityContext'
import { ContentProvider } from '@/lib/contentContext'
import { loadCommunityContent } from '@/lib/loadCommunityContent'
import { contentVersion } from '@/lib/contentVersion'
import SiteChrome from '@/components/SiteChrome'
import RefreshContentOnReturn from '@/components/RefreshContentOnReturn'
import { currentYear } from '@/lib/currentYear'

// ─────────────────────────────────────────────────────────────────────────────
// Everything public lives under a community segment.
//
// The community is resolved here, on the server, from the path — so the page
// already knows which directory it is before any JavaScript runs. An unknown
// slug 404s rather than silently falling back to the default: /baltimore when
// Baltimore doesn't exist should say so, not quietly show Philadelphia under a
// Baltimore URL.
//
// This layout persists across navigations between the screens below it, which
// is what lets SiteChrome hold the GPS watch and the header without either
// restarting on every move.
// ─────────────────────────────────────────────────────────────────────────────

async function resolveFromPath(slug: string) {
  const all = await listCommunities()
  const community = all.find((c) => c.slug === slug)
  // The switcher (SiteHeader, via CommunityProvider) only ever offers
  // published communities — a hidden one reaching this far already got past
  // proxy.ts's own gate (see that file), but that only protects the
  // request THAT'S for it; every other community's page still rendered this
  // same list unfiltered, so a hidden community showed up as a switcher
  // option to any visitor on a published one. The one exception is the
  // hidden community currently being viewed itself: it still needs to
  // render as the switcher's own selected value.
  const communities = all.filter((c) => c.visible || c.slug === slug)
  return { community, communities }
}

export async function generateMetadata(props: LayoutProps<'/[community]'>): Promise<Metadata> {
  const { community: slug } = await props.params
  const { community } = await resolveFromPath(slug)
  if (!community) return {}

  // Admin-edited name and home page words win; the community row is the fallback, and the
  // built-in defaults cover a settings table that hasn't been migrated yet.
  const settings = await getSiteSettings(community.slug).catch(() => SITE_SETTINGS_DEFAULTS)
  const title = settings.name || community.name
  const description = shareDescription(settings) || community.mission

  return {
    title,
    description,
    // Shared links land in WhatsApp and iMessage far more often than in a
    // browser address bar, so the preview card is the first impression.
    openGraph: {
      title,
      description,
      siteName: title,
      type: 'website',
    },
    twitter: { card: 'summary', title, description },
  }
}

// Every screen below is static output, so a community, category or listing
// added since the deploy is rendered whole on its first request (and kept)
// before it's served, rather than served the App Shell first. With Partial
// Prefetching on, that is what lets an address it doesn't know still answer
// 404: notFound() runs before anything is sent. The build fails if a screen
// below reads the request or uncached data.
export const ensureStatic = 'navigation'

// And so a navigation into a community's screens waits for the server, on
// purpose: this layout reads the community from the address before anything
// else, to answer 404 for one that doesn't exist, and every screen below
// reads it too, for that community's listings. Next's instant-navigation
// check (dev only) otherwise reports each screen as "URL data outside of
// <Suspense>" (Nov 26). A boundary around a whole screen was tried on the
// category pages and painted an empty page first, then jumped (Nov 24).
// Nothing changes at runtime: this only states what's expected. Next checks
// each page on its own, so every page below says the same, except About,
// whose text is the same for every community: only its count waits, inside
// a boundary of its own, and a navigation to it is instant.
// src/test/instantNavigation.test.ts keeps that so.
export const instant = false

/** Prerenders a page per community at build time. The list is small and
 *  changes when an admin adds a community, not per request. */
export async function generateStaticParams() {
  const communities = await listCommunities()
  return communities.map((c) => ({ community: c.slug }))
}

export default async function CommunityLayout(props: LayoutProps<'/[community]'>) {
  const { community: slug } = await props.params
  const { community, communities } = await resolveFromPath(slug)
  if (!community) notFound()

  // Fetched here, on the server, so the HTML ships with the real categories,
  // branding and sections instead of the five client-side requests these used
  // to be. The layout is the right place: every screen below it needs this,
  // and it isn't re-fetched when navigating between them.
  //
  // That last part is why RefreshContentOnReturn exists below. Not re-fetching
  // per navigation is the point, but nothing else re-fetched it either, so an
  // already-open tab held whatever it loaded with until a full reload — an
  // admin's rename or newly published form never reached it. See that
  // component for the whole story.
  const [content, version] = await Promise.all([loadCommunityContent(community.slug), contentVersion(community.slug)])

  return (
    <CommunityProvider community={community} communities={communities}>
      <ContentProvider content={content}>
        {/* Renders nothing; asks whether the content above changed when the
            tab is next looked at, or the network comes back, and re-asks
            the server for it if so. */}
        <RefreshContentOnReturn community={community.slug} version={version} />
        {/* The brand color is per-community now, so it's set here rather than on
            <html> in the root layout — switching community restyles the site
            without a reload. globals.css still holds the build-time fallback. */}
        <div
          className="contents"
          data-public-site
          style={{ '--color-primary': community.themeColor, '--brand': community.themeColor } as React.CSSProperties}
        >
          <SiteChrome year={await currentYear()}>{props.children}</SiteChrome>
        </div>
      </ContentProvider>
    </CommunityProvider>
  )
}
