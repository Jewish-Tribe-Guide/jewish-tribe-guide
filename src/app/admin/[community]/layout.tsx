import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { listCommunities } from '@/lib/communityStore'
import { CommunityProvider } from '@/lib/communityContext'
import { ContentProvider } from '@/lib/contentContext'
import { loadCommunityContent } from '@/lib/loadCommunityContent'
import AdminAuthGate from '@/components/admin/AdminAuthGate'

// ─────────────────────────────────────────────────────────────────────────────
// A separate admin console per community — /philly/admin and /ues/admin are
// different route trees (this one, parameterized), each locked to its own
// community by the URL itself, the same way the public /[community] layout
// resolves. An unknown slug 404s rather than falling back to some default,
// same reasoning as the public layout: /baltimore/admin when Baltimore
// doesn't exist should say so, not quietly open Philadelphia's queue.
//
// This used to be one shared console with a cookie-based switcher
// (ADMIN_COMMUNITY_COOKIE) instead of a URL segment. That required reading
// cookies() in this layout — a genuine per-viewer runtime read Cache
// Components won't prerender/cache away — and, worse, meant every admin
// shared literally one editable state: switching community only changed
// which community THIS layout resolved to, not which community a request
// was actually for, so nothing distinguished "the Philly admin" from "the
// UES admin" as places instead of a toggle. A real URL segment fixes both:
// it's build-time enumerable again (generateStaticParams below), and two
// admins editing different communities are just on different pages, the way
// two browser tabs on /philly and /ues already are on the public site.
//
// The editors below render the same content hooks the public site does
// (useCategories, useSiteSettings, useForms, and the device preview that
// renders the real home screen) — those resolve their community from
// context, so the console needs a CommunityProvider/ContentProvider of its
// own, same as the public layout.
// ─────────────────────────────────────────────────────────────────────────────

async function resolveFromPath(slug: string) {
  const communities = await listCommunities()
  const community = communities.find((c) => c.slug === slug)
  return { community, communities }
}

// As the public [community] layout: every screen below is static output,
// so a community added since the deploy is rendered whole on its first
// request rather than sent a shell first. With Partial Prefetching on, both
// other ways failed for such a community (Nov 21): reading the address
// before a boundary bailed out of the prerender, and reading it inside one
// cut the page's stream off (React #412). ensureStatic = false changed
// neither.
export const ensureStatic = 'navigation'

/** Prerenders a page per community at build time — same reasoning as the
 *  public [community] layout's own generateStaticParams. */
export async function generateStaticParams() {
  const communities = await listCommunities()
  return communities.map((c) => ({ community: c.slug }))
}

/** The tab says whose admin it is; without this every community's console
 *  took the root layout's title, the first community's name. */
export async function generateMetadata(props: LayoutProps<'/admin/[community]'>): Promise<Metadata> {
  const { community: slug } = await props.params
  const { community } = await resolveFromPath(slug)
  // Never in a search result, whatever robots.txt says.
  return community ? { title: `Admin · ${community.name}`, robots: { index: false, follow: false } } : {}
}

export default async function AdminLayout(props: LayoutProps<'/admin/[community]'>) {
  const { community: slug } = await props.params
  const { community, communities } = await resolveFromPath(slug)
  if (!community) notFound()

  // Fetched here, on the server, so the editors' content hooks (which read
  // from context, not a fetch — see loadCommunityContent's own doc) have
  // something to read. Without this the console would throw on load.
  const content = await loadCommunityContent(community.slug)

  return (
    <CommunityProvider community={community} communities={communities}>
      <ContentProvider content={content}>
        {/* key={community.slug}: forces the whole subtree — every admin
            panel below the auth gate — to remount when the URL's community
            segment changes. Several of them (CategoryManager, ModerationQueue,
            SiteSettingsEditor, …) do their own authenticated fetch in a
            mount-only effect, exactly like the public site's content used to
            before loadCommunityContent — a plain client-side navigation
            between /philly/admin and /ues/admin updates this layout's props
            but does NOT by itself re-run those effects, so without the key
            switching community would leave the panel you're looking at
            showing the OLD community's data under the new community's URL.
            Real routes now live under here (/admin/[community],
            /admin/[community]/categories, …) — this one gate covers every
            one of them, subscribing to the Supabase session once at the
            layout level (which persists across sibling-route navigations)
            instead of every route re-doing its own session check. */}
        {/* data-admin-site: a phone's admin pages are white, as the public
            site's are (globals.css, the user, Dec 11). */}
        <div className="contents" data-admin-site>
          <AdminAuthGate key={community.slug} community={community.slug}>
            {props.children}
          </AdminAuthGate>
        </div>
      </ContentProvider>
    </CommunityProvider>
  )
}
