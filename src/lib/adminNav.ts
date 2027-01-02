import { features } from './features'

// /admin and /inbox's real, externally-visible URLs — masked via a rewrite in
// next.config.ts onto the actual (internal) route files, since both live
// outside /[community] and would otherwise inherit its public SiteChrome (see
// src/app/admin/[community]/layout.tsx's own comment). Every internal
// link/pathname comparison in the admin UI should go through these rather
// than a literal '/admin' string, so they stay correct against what the
// browser's address bar (and usePathname()) actually shows post-rewrite.
//
// Admin is per-community now — /philly/admin and /ues/admin are genuinely
// different route trees (src/app/admin/[community]/...), each locked to its
// own community by the URL itself. `adminBase`/`adminAreas` take the
// community explicitly rather than hardcoding one, so every caller reads its
// community from context (useCommunitySlug()) instead of assuming 'philly'.
/** An area in the nav tapped while it's already open: its own list again,
 *  as the address alone doesn't tell a screen with one open (the user, Oct
 *  31: tapping To do from a change did nothing). */
export const ADMIN_AREA_TAPPED = 'admin-area-tapped'

export function adminBase(community: string): string {
  return `/${community}/admin`
}

// /inbox has no per-community split (it's a single hospital-facing queue,
// not scoped by community) — stays hardcoded, same known limitation as
// before.
export const INBOX_BASE = '/philly/inbox'

// Every page of a community's admin, each with an address.
export type AdminTab =
  | 'queue'
  | 'responses'
  | 'places'
  | 'categories'
  | 'settings'
  | 'name'
  | 'team'
  | 'campaigns'
  | 'lists'
  | 'newsletters'
  | 'current'
  | 'home'
  | 'categoryPages'
  | 'forms'
  | 'metrics'
  | 'location'
  | 'pages'
  | 'communities'

export type AdminTabLink = { tab: AdminTab; href: string; label: string }

// The console's four areas (page E, approved Jan 2): To do, Places,
// Categories and Settings, all four in the sidebar and along a phone's
// bottom. Each opens one list, and its other pages open from that list's
// rows, with a way back; no tabs. Until Jan 2 they were To do, Places, Site
// and Reports, with Settings behind a gear.
//
// What an admin doesn't tend (the home page's editor, a category's fields,
// Reports, the default location) is the site owner's: it opens from
// Settings for them alone (ownerPages below), at the address it always had.
export type AdminArea = 'todo' | 'places' | 'categories' | 'settings'

export type AdminAreaLinks = { area: AdminArea; label: string; href: string; tabs: AdminTabLink[] }

/** Settings' pages that are the site owner's alone, as rows there. About
 *  and Privacy, and Communities, are every community's, so they open in the
 *  superadmin console. */
export function ownerPages(community: string): AdminTabLink[] {
  const base = adminBase(community)
  return [
    { tab: 'home', href: `${base}/home`, label: 'Home page' },
    { tab: 'categoryPages', href: `${base}/category-pages`, label: 'Category pages' },
    // Held back for now (see features.ts).
    ...(features.formsTab ? [{ tab: 'forms' as const, href: `${base}/forms`, label: 'Forms' }] : []),
    { tab: 'metrics', href: `${base}/metrics`, label: 'Reports' },
    // Where a visitor is taken to be until they set their own (Nov 19).
    { tab: 'location', href: `${base}/location`, label: 'Default location' },
    { tab: 'pages', href: '/admin/pages', label: 'About and Privacy' },
    { tab: 'communities', href: '/admin', label: 'Communities' },
  ]
}

export function adminAreas(community: string): AdminAreaLinks[] {
  const base = adminBase(community)
  const areas: Omit<AdminAreaLinks, 'href'>[] = [
    {
      area: 'todo',
      label: 'To do',
      tabs: [
        { tab: 'queue', href: base, label: 'To do' },
        { tab: 'responses', href: `${base}/responses`, label: 'Feedback' },
      ],
    },
    { area: 'places', label: 'Places', tabs: [{ tab: 'places', href: `${base}/places`, label: 'Places' }] },
    { area: 'categories', label: 'Categories', tabs: [{ tab: 'categories', href: `${base}/categories`, label: 'Categories' }] },
    {
      area: 'settings',
      label: 'Settings',
      tabs: [
        { tab: 'settings', href: `${base}/settings`, label: 'Settings' },
        { tab: 'name', href: `${base}/name`, label: 'Name and logo' },
        { tab: 'team', href: `${base}/team`, label: 'Admins' },
        { tab: 'campaigns', href: `${base}/campaigns`, label: 'Campaigns' },
        { tab: 'lists', href: `${base}/lists`, label: 'Lists' },
        { tab: 'newsletters', href: `${base}/newsletters`, label: 'Newsletters' },
        // All an admin is told of the watches (StaysCurrent, Dec 24).
        { tab: 'current', href: `${base}/current`, label: 'How it works' },
        ...ownerPages(community),
      ],
    },
  ]
  // An area's own link opens its list.
  return areas.map((a) => ({ ...a, href: a.tabs[0].href }))
}

// Paths a tab covers besides its own. Reports opens History, every search
// nobody found and What changed. A watch's own pages still open by address.
const TAB_ALSO_COVERS: Partial<Record<AdminTab, string[]>> = {
  // Set-up's screens open from To do's card (Dec 31).
  queue: ['/setup'],
  places: ['/watches'],
  metrics: ['/history', '/searches', '/changes'],
  // Forms is no row in Settings while it's held back (see features.ts).
  categoryPages: ['/forms'],
}

/** Which area is open and which tab is lit, for the current path. The
 *  queue (the console's own base URL) only matches exactly — every other
 *  href starts with it. Any other tab matches its own path and everything
 *  under it ('/philly/admin/categories' also covers a category's own page
 *  at /philly/admin/categories/cat:<id>). A path no tab owns opens nothing. */
export function adminNavPosition(
  pathname: string,
  community: string,
): { area: AdminArea; tab: AdminTab } | null {
  const base = adminBase(community)
  const under = (path: string) => pathname === path || pathname.startsWith(`${path}/`)
  for (const a of adminAreas(community)) {
    for (const t of a.tabs) {
      const also = (TAB_ALSO_COVERS[t.tab] ?? []).map((p) => `${base}${p}`)
      if (t.href === base ? pathname === base || also.some(under) : [t.href, ...also].some(under)) return { area: a.area, tab: t.tab }
    }
  }
  return null
}

// The standalone superadmin console's own tab bar (/admin, no community
// segment — src/app/admin/page.tsx and src/app/admin/pages/page.tsx). Kept
// separate from adminAreas above rather than folded in: those pages are
// per-community (base derives from a community slug), these two screens are
// genuinely cross-community and live outside every community's own console
// entirely — About/Privacy used to have a "Pages" tab inside
// /{community}/admin too, gated by the same global SUPERADMIN_EMAILS check
// underneath, but that only ever worked for a superadmin and dead-ended in
// "Not authorized" for every other admin of that community. Moving it here instead of just hiding it means there's exactly one
// admin-emails page, not one that quietly differs per community.
export type SuperAdminTab = 'communities' | 'pages'

export function superAdminTabs(): { tab: SuperAdminTab; href: string; label: string }[] {
  return [
    { tab: 'communities', href: '/admin', label: 'Communities' },
    { tab: 'pages', href: '/admin/pages', label: 'Pages' },
  ]
}
