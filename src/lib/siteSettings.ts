import { community } from '@/community.config'

// ─────────────────────────────────────────────────────────────────────────────
// Site settings types.
//
// The admin-editable slice of on-page branding text — everything else in
// community.config.ts (region, timezone, feature flags, theme color) stays
// code-only. Server code reads/writes via siteSettingsStore.ts; the page gets
// them from the community layout's content (see useSiteSettings.ts).
//
// NOTE: the browser tab <title>, the search-engine meta description, and the
// PWA manifest (src/app/layout.tsx, src/app/manifest.ts) are computed at
// build/module-load time straight from community.config.ts — they do NOT
// pick up edits made here. Making those dynamic would mean converting them to
// an async, per-request lookup; out of scope for now.
// ─────────────────────────────────────────────────────────────────────────────

/** The map card's picture. `credit` is the line its licence asks to be shown
 *  on it ("© OpenStreetMap contributors" for the street map that
 *  scripts/map-card-picture.mjs makes); an admin's own photo has none, and
 *  replacing the picture drops it. */
export type MapCardPhoto = { url: string; alt: string; credit?: string }

export type SiteSettings = {
  /** Site name — the header title, footer name, and copyright line. */
  name: string
  /** The home's old heading. Not edited in the admin since Nov 4: the
   *  phone's heading for screen readers is the big line now. */
  heroTitle: string
  /** What a shared link said under the name until Nov 4, and still does
   *  while the big line and the line under it are both empty (see
   *  shareDescription). Not edited in the admin any more. */
  mission: string
  /** A pasted image URL shown in the header instead of the built-in Star of
   *  David mark. Null/empty keeps the default mark. */
  logoUrl: string | null
  /** Whether the footer's "Send feedback" button/form is shown at all. */
  feedbackEnabled: boolean
  /** The footer link text that opens the feedback form (an arrow is appended
   *  in the UI, no need to include one here). */
  feedbackButtonLabel: string
  /** The feedback modal's heading. */
  feedbackHeading: string
  /** Shown after a successful feedback submission. */
  feedbackSuccessMessage: string
  /** Mobile only — the bottom tab bar, in order. Empty falls back to
   *  DEFAULT_MOBILE_TABS, so this never has to be configured. Desktop has no
   *  tab bar and ignores this entirely. */
  mobileTabs: MobileTabConfig[]
  /** The search box's placeholder text, on both devices — e.g. "Search —
   *  kosher food, mikvah, shuls, schools…". Shared rather than split per
   *  device: it's describing the same search to the same content. */
  searchPlaceholder: string
  /** Desktop only — the header's top-level nav items (Categories / Map /
   *  More, by default), in order. Empty falls back to
   *  DEFAULT_DESKTOP_NAV_ITEMS. Mobile has no top nav and ignores this. */
  desktopNavItems: DesktopNavItem[]
  /** Desktop only — the Email Signup (SubscribeSection) card's eyebrow/
   *  heading. */
  desktopSubscribeEyebrow: string
  desktopSubscribeHeading: string
  /** Desktop only — the warm hero band's bold headline. */
  desktopHeroHeadline: string
  /** Desktop only — the smaller supporting line under the headline. Empty
   *  renders the headline alone. */
  desktopHeroSubhead: string
  /** Desktop only — the hero band's photo. Null shows the CSS gradient
   *  placeholder instead. */
  desktopHeroImage: { url: string; alt: string } | null
  /** Desktop only — the photo on the home's "Everything on one map" card
   *  (board G3, Nov 11). Null draws the card's plain map glyph instead.
   *  Needs migration 095; reads as null without it. */
  desktopMapImage: MapCardPhoto | null
  /** Right now's Shabbos shopping, on a Friday or Erev Yom Tov: the items
   *  it looks for, in order. The guide can't tell which items are for
   *  Shabbos, so an admin names them. */
  beforeCandleItems: string[]
  /** What Right now answers on a weekday (board V1, Nov 15): category ids,
   *  in order, at most MAX_RIGHT_NOW. Null is the ready-made choice: the
   *  first two categories whose places say their hours. Needs migration
   *  098; reads as null without it. */
  rightNowCategories: string[] | null
  /** How far, in miles, a place can be from the visitor (or the community's
   *  centre) and still count toward the map's automatic "fit everything"
   *  zoom (ResourceMap's zoomRadiusMiles). Null means no cap. It lived on
   *  the Map's category row until that row went (migration 125, Nov 30). */
  mapZoomRadiusMiles: number | null
}

/** How many answers Right now shows on a weekday. */
export const MAX_RIGHT_NOW = 2

/** Where Before candles starts until an admin changes it. */
export const DEFAULT_BEFORE_CANDLE_ITEMS = ['Challah', 'Wine', 'Chicken']

/** More than this and Before candles stops being one answer. */
export const MAX_BEFORE_CANDLE_ITEMS = 6

/** One entry in the desktop header's top nav, or in the "More" panel it can
 *  nest one level of. */
export type DesktopNavItem = {
  /** Stable key — kept across renames/reorders so a rename can't read as
   *  "removed then added". */
  id: string
  label: string
  /** 'categories-menu' is the one fixed built-in — the mega-menu driven by
   *  Home page sections, always the same panel, can't point anywhere else.
   *  'more-menu' is a tab (lib/navTabs.ts): its `items` are all 'link' (one
   *  is a link on the site, two a dropdown) or all 'heading'. A top-level
   *  'link' is a tab saved before tabs, holding one link. A 'heading' is
   *  only ever inside a tab, its `items` its links. */
  kind: 'categories-menu' | 'more-menu' | 'link' | 'heading'
  /** Only for kind 'link': a built-in destination (see
   *  BUILT_IN_DESKTOP_LINK_TARGETS) or a CardDef id (category slug / form
   *  id), same targets a mobile tab can point at. */
  target?: string
  /** For kind 'more-menu' and 'heading': their own ordered items. Nothing
   *  goes deeper than a tab's headings' links. */
  items?: DesktopNavItem[]
}

/** The desktop nav's built-in link destinations — whole app screens/actions
 *  rather than one category. 'map' is hidden when the community has no Map
 *  pseudo-category, same gating the mobile tab bar and the old hardcoded nav
 *  already applied. 'feedback' opens the feedback modal instead of
 *  navigating. */
export const BUILT_IN_DESKTOP_LINK_TARGETS = ['map', 'you', 'about', 'privacy', 'feedback', 'changes', 'events'] as const

/** What the desktop top nav has always been, as data — the fallback whenever
 *  nothing has been configured. Exactly today's hardcoded structure. */
export const DEFAULT_DESKTOP_NAV_ITEMS: DesktopNavItem[] = [
  { id: 'categories', label: 'Categories', kind: 'categories-menu' },
  { id: 'map', label: 'Map', kind: 'link', target: 'map' },
  // Saved places and searches (Oct 14), between Map and More (board YouDesk).
  { id: 'you', label: 'You', kind: 'link', target: 'you' },
  {
    id: 'more',
    label: 'More',
    kind: 'more-menu',
    items: [
      { id: 'about', label: 'About', kind: 'link', target: 'about' },
      { id: 'feedback', label: 'Feedback', kind: 'link', target: 'feedback' },
      { id: 'privacy', label: 'Privacy', kind: 'link', target: 'privacy' },
    ],
  },
]

/** One entry in the mobile bottom tab bar. */
export type MobileTabConfig = {
  /** Stable key — kept across renames/reorders so React doesn't remount the
   *  tab (and so a rename can't silently read as "removed then added"). */
  id: string
  /** The text under the icon. */
  label: string
  /** Where the tab goes. The built-in screens are 'categories' (the home),
   *  'map', 'feedback', 'browse' (every category, grouped; with the Today
   *  home) and 'you' (saved places and searches); any other value is a CardDef id (a category slug, or a
   *  form id like 'support') and opens exactly what tapping that card on the
   *  home screen opens. */
  target: string
}

/** The built-in targets, which behave differently from card targets: they're
 *  whole app screens rather than one category, and two of them are gated on
 *  site config (a Map category existing, feedback being enabled). */
export const BUILT_IN_TAB_TARGETS = ['categories', 'map', 'feedback', 'browse', 'you', 'changes', 'events'] as const
export type BuiltInTabTarget = (typeof BUILT_IN_TAB_TARGETS)[number]

export function isBuiltInTabTarget(target: string): target is BuiltInTabTarget {
  return (BUILT_IN_TAB_TARGETS as readonly string[]).includes(target)
}

/** A phone's bottom bar stops being scannable past five items — the labels
 *  shrink to nothing and the touch targets start crowding each other. Enforced
 *  in the admin editor and defended again on read. */
export const MAX_MOBILE_TABS = 5

/** What the tab bar has always been, as data — the fallback whenever nothing
 *  has been configured. */
export const DEFAULT_MOBILE_TABS: MobileTabConfig[] = [
  { id: 'categories', label: 'Categories', target: 'categories' },
  { id: 'map', label: 'Map', target: 'map' },
  { id: 'you', label: 'You', target: 'you' },
  { id: 'feedback', label: 'Feedback', target: 'feedback' },
]

export const DEFAULT_HERO_TITLE = 'What are you looking for?'

export const DEFAULT_FEEDBACK_BUTTON_LABEL = 'Have general feedback about the site? Send a note'
export const DEFAULT_FEEDBACK_HEADING = 'Feedback'
export const DEFAULT_FEEDBACK_SUCCESS_MESSAGE = 'We read every note. If you left an email, we’ll write back.'

export const DEFAULT_SEARCH_PLACEHOLDER = 'Ask a question: food, minyan times, mikvah…'

// Every desktop card's default eyebrow/heading — exactly today's literal
// strings, so nothing changes on screen until an admin edits one. See
// DesktopTopicsManager's CARD_META for the admin labels ("Davening Times
// Card", etc.) these fields' inputs are grouped under.
export const DEFAULT_DESKTOP_SUBSCRIBE_EYEBROW = 'Email updates'
export const DEFAULT_DESKTOP_SUBSCRIBE_HEADING = 'Stay in the Loop'

// Same split HeroHeading.tsx's own splitMission() does, duplicated rather
// than imported: that's a 'use client' component and this defaults object is
// also read server-side (getSiteSettingsUncached's fallback). Only used here
// to seed a sensible one-time default — HeroHeading keeps doing the real
// split on `mission` for any settings row saved before this field existed.
export function defaultHeroSplit(mission: string): { headline: string; subhead: string } {
  const trimmed = mission.trim()
  const i = trimmed.indexOf(' — ')
  if (i === -1) return { headline: trimmed, subhead: '' }
  return { headline: trimmed.slice(0, i).trim(), subhead: trimmed.slice(i + 3).trim() }
}
const heroSplit = defaultHeroSplit(community.mission)

/** What a shared link says under the site's name, and the page's meta
 *  description: the home page's big line and the line under it, so the same
 *  words aren't kept in two places (the user, Nov 4). */
export function shareDescription(s: Pick<SiteSettings, 'desktopHeroHeadline' | 'desktopHeroSubhead' | 'mission'>): string {
  const headline = s.desktopHeroHeadline.trim()
  const subhead = s.desktopHeroSubhead.trim()
  if (!headline || !subhead) return headline || subhead || s.mission.trim()
  return /[.!?:;—-]$/.test(headline) ? `${headline} ${subhead}` : `${headline}. ${subhead}`
}

/** The code-configured defaults — used as the client fallback (if the API is
 *  unreachable) and whenever no row exists yet in `site_settings`. */
export const SITE_SETTINGS_DEFAULTS: SiteSettings = {
  name: community.name,
  heroTitle: DEFAULT_HERO_TITLE,
  mission: community.mission,
  logoUrl: null,
  feedbackEnabled: true,
  feedbackButtonLabel: DEFAULT_FEEDBACK_BUTTON_LABEL,
  feedbackHeading: DEFAULT_FEEDBACK_HEADING,
  feedbackSuccessMessage: DEFAULT_FEEDBACK_SUCCESS_MESSAGE,
  mobileTabs: DEFAULT_MOBILE_TABS,
  searchPlaceholder: DEFAULT_SEARCH_PLACEHOLDER,
  desktopNavItems: DEFAULT_DESKTOP_NAV_ITEMS,
  desktopSubscribeEyebrow: DEFAULT_DESKTOP_SUBSCRIBE_EYEBROW,
  desktopSubscribeHeading: DEFAULT_DESKTOP_SUBSCRIBE_HEADING,
  desktopHeroHeadline: heroSplit.headline,
  desktopHeroSubhead: heroSplit.subhead,
  desktopHeroImage: community.heroImage,
  desktopMapImage: null,
  beforeCandleItems: DEFAULT_BEFORE_CANDLE_ITEMS,
  rightNowCategories: null,
  mapZoomRadiusMiles: null,
}

/** Bump when the icon RENDERING changes — the inset, the trim, the padding
 *  colour, anything that alters the generated PNG for an unchanged logo.
 *
 *  Learned the hard way. The first version of iconVersion keyed only on the
 *  logo URL, which is correct for "the admin uploaded a new logo" and useless
 *  for "we changed how the icon is drawn": the URL stays identical, so the CDN
 *  and every phone keep serving the previously-rendered PNG and the change is
 *  invisible no matter how many times it deploys. The token has to describe
 *  what the icon LOOKS like, and that depends on the renderer as much as the
 *  source. */
const ICON_RENDER_VERSION = 2

/** A short token that changes whenever the logo — or the way it is rendered —
 *  does.
 *
 *  The icon endpoints (/icons/192, /icons/512, …) render from the admin's
 *  uploaded logo, and their URLs never varied — so uploading a new logo left
 *  every cache in the chain serving the old picture: the CDN for an hour under
 *  the route's own Cache-Control, and a phone's home screen indefinitely,
 *  since an OS bakes that icon in when the site is added and has no reason to
 *  refetch a URL that hasn't changed. Which is exactly what happened: the new
 *  logo appeared on the site immediately and the home-screen icon stayed the
 *  old one.
 *
 *  Appending this to the icon URLs makes a new logo a new URL, so nothing can
 *  serve a stale one. Derived from the URL rather than random, so it's stable
 *  across builds and requests — a value that changed per deploy would defeat
 *  the caching entirely. */
export function iconVersion(logoUrl: string | null | undefined): string {
  const value = logoUrl?.trim()
  if (!value) return `0-${ICON_RENDER_VERSION}`
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0
  }
  return `${Math.abs(hash).toString(36)}-${ICON_RENDER_VERSION}`
}

/** What changed (step 7a) isn't linked from the site by default, but an
 *  admin can put it on a phone tab or a header link to see it, and take it
 *  off again (the user, Nov 15). Its page answers while either has it. */
export function changesLinked(settings: Pick<SiteSettings, 'mobileTabs' | 'desktopNavItems'>): boolean {
  return linkedTo(settings, 'changes')
}

/** Events (Dec 5) are off until an admin puts Events on a phone tab or a
 *  header link, as What changed is. While neither has it there is no
 *  Events page, no Map chip, no line on a listing and no reading: no page
 *  has the Events field (withEventsField, events.ts). */
export function eventsLinked(settings: Pick<SiteSettings, 'mobileTabs' | 'desktopNavItems'>): boolean {
  return linkedTo(settings, 'events')
}

/** Whether a phone tab or a header link, at any depth, goes to `target`. */
function linkedTo(settings: Pick<SiteSettings, 'mobileTabs' | 'desktopNavItems'>, target: string): boolean {
  const inNav = (items: readonly DesktopNavItem[] | undefined): boolean =>
    (items ?? []).some((i) => (i.kind === 'link' && i.target === target) || inNav(i.items))
  return settings.mobileTabs.some((t) => t.target === target) || inNav(settings.desktopNavItems)
}
