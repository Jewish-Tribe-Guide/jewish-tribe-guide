import { cacheLife, cacheTag } from 'next/cache'
import { communityPagesTag, TAGS } from './cacheTags'
import { getAdminClient } from './supabase/admin'
import { readCommunity } from './communityStore'
import {
  DEFAULT_DESKTOP_NAV_ITEMS,
  DEFAULT_MOBILE_TABS,
  MAX_MOBILE_TABS,
  RETIRED_TARGETS,
  SITE_SETTINGS_DEFAULTS,
  DEFAULT_BEFORE_CANDLE_ITEMS,
  MAX_RIGHT_NOW,
  MAX_BEFORE_CANDLE_ITEMS,
  defaultHeroSplit,
  type DesktopNavItem,
  type MobileTabConfig,
  type MapCardPhoto,
  type SiteSettings,
} from './siteSettings'

const ROW_ID = 'default'

type Row = {
  id: string
  name: string
  hero_title: string
  mission: string
  logo_url: string | null
  feedback_enabled: boolean
  feedback_heading: string
  feedback_success_message: string
  mobile_tabs: unknown
  search_placeholder: string | null
  desktop_nav_items: unknown
  desktop_subscribe_eyebrow: string | null
  desktop_subscribe_heading: string | null
  desktop_hero_headline: string | null
  desktop_hero_subhead: string | null
  desktop_hero_image: unknown
  /** Migration 095; absent from the row before it runs. */
  desktop_map_image?: unknown
  /** Migration 098. Absent on a row read before it's applied. */
  right_now_categories?: unknown
  /** Migration 125. Absent on a row read before it's applied. */
  map_zoom_radius_miles?: number | null
  /** Nothing reads this: the admin's accent colour was never applied to the
   *  site, and the redesign's one look retired it. The column stays rather
   *  than dropping data with a migration. */
  desktop_accent_color: string | null
  /** Migration 067. Absent on a row read before it's applied. Its other
   *  columns, home_style and today_hidden, were the Today home's, removed
   *  Nov 28; nothing reads them. */
  before_candle_items?: unknown
}

// jsonb comes back as whatever was written, and this column predates nothing —
// it can legitimately be null (migration not yet run, or never configured).
// Anything that isn't a usable array of tabs falls back to the built-in trio
// rather than rendering an empty or half-broken bar on every phone.
function toMobileTabs(raw: unknown): MobileTabConfig[] {
  if (!Array.isArray(raw)) return DEFAULT_MOBILE_TABS
  const tabs = raw.flatMap((entry): MobileTabConfig[] => {
    if (!entry || typeof entry !== 'object') return []
    const { id, label, target } = entry as Record<string, unknown>
    if (typeof id !== 'string' || typeof label !== 'string' || typeof target !== 'string') return []
    // A blank target is a tab with nothing in it yet: kept, not shown.
    if (!id.trim() || !label.trim()) return []
    if (RETIRED_TARGETS.includes(target.trim())) return []
    return [{ id, label, target: target.trim() }]
  })
  return tabs.some((t) => t.target) ? tabs.slice(0, MAX_MOBILE_TABS) : DEFAULT_MOBILE_TABS
}

// Same shape as toMobileTabs above: jsonb comes back as whatever was
// written (or null pre-migration/pre-first-save), so anything that isn't a
// usable nav item list falls back to the fixed Categories/Map/More
// structure rather than rendering an empty header nav.
function toDesktopNavItem(entry: unknown): DesktopNavItem | null {
  if (!entry || typeof entry !== 'object') return null
  const { id, label, kind, target, items } = entry as Record<string, unknown>
  if (typeof id !== 'string' || !id.trim() || typeof label !== 'string' || !label.trim()) return null
  if (kind !== 'categories-menu' && kind !== 'more-menu' && kind !== 'link' && kind !== 'heading') return null
  if (kind === 'link' && (typeof target !== 'string' || !target.trim())) return null
  if (kind === 'link' && RETIRED_TARGETS.includes((target as string).trim())) return null
  if (kind === 'more-menu' || kind === 'heading') {
    const subItems = Array.isArray(items) ? items.flatMap((i) => toDesktopNavItem(i) ?? []) : []
    return { id, label, kind, items: subItems }
  }
  return kind === 'link' ? { id, label, kind, target: target as string } : { id, label, kind }
}

function toDesktopNavItems(raw: unknown): DesktopNavItem[] {
  if (!Array.isArray(raw)) return DEFAULT_DESKTOP_NAV_ITEMS
  const items = raw.flatMap((entry) => toDesktopNavItem(entry) ?? [])
  return items.length ? items : DEFAULT_DESKTOP_NAV_ITEMS
}

function toHeroImage(raw: unknown): { url: string; alt: string } | null {
  if (!raw || typeof raw !== 'object') return null
  const { url, alt } = raw as Record<string, unknown>
  if (typeof url !== 'string' || !url.trim()) return null
  return { url, alt: typeof alt === 'string' ? alt : '' }
}

/** The map card's picture, keeping the credit its licence asks for. */
export function toMapCardPhoto(raw: unknown): MapCardPhoto | null {
  const photo = toHeroImage(raw)
  if (!photo) return null
  const { credit } = raw as Record<string, unknown>
  return typeof credit === 'string' && credit.trim() ? { ...photo, credit: credit.trim() } : photo
}

/** The admin's item names: trimmed, no blanks or repeats, at most
 *  MAX_BEFORE_CANDLE_ITEMS. Null (never set, or 067 not applied) is the
 *  starting list; an empty list is the admin's own "none". */
/** Right now's chosen categories: ids, each once, at most MAX_RIGHT_NOW.
 *  Null (the ready-made choice) for anything else, including no column. */
export function toRightNowCategories(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && id.trim() !== ''))].slice(0, MAX_RIGHT_NOW)
}

/** The map's zoom cap: a positive number of miles, or none. */
export function toZoomRadius(raw: unknown): number | null {
  const n = typeof raw === 'string' ? Number(raw) : raw
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null
}

export function toBeforeCandleItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return DEFAULT_BEFORE_CANDLE_ITEMS
  const seen = new Set<string>()
  const items: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string') continue
    const name = entry.trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    items.push(name)
  }
  return items.slice(0, MAX_BEFORE_CANDLE_ITEMS)
}

function toSettings(row: Row | null, fallback: SiteSettings = SITE_SETTINGS_DEFAULTS): SiteSettings {
  if (!row) return fallback
  const mission = row.mission
  const heroSplit = defaultHeroSplit(mission)
  return {
    name: row.name,
    heroTitle: row.hero_title,
    mission,
    logoUrl: row.logo_url,
    feedbackEnabled: row.feedback_enabled,
    feedbackHeading: row.feedback_heading,
    feedbackSuccessMessage: row.feedback_success_message,
    mobileTabs: toMobileTabs(row.mobile_tabs),
    searchPlaceholder: row.search_placeholder || fallback.searchPlaceholder,
    desktopNavItems: toDesktopNavItems(row.desktop_nav_items),
    desktopSubscribeEyebrow: row.desktop_subscribe_eyebrow || fallback.desktopSubscribeEyebrow,
    desktopSubscribeHeading: row.desktop_subscribe_heading || fallback.desktopSubscribeHeading,
    // Pre-migration/pre-first-save rows have no desktop hero fields of their
    // own yet — fall back to splitting this row's real mission, same as the
    // defaults object does at seed time, so an existing community's hero
    // doesn't blank out until someone opens the new Desktop tab.
    desktopHeroHeadline: row.desktop_hero_headline || heroSplit.headline,
    desktopHeroSubhead: row.desktop_hero_subhead ?? heroSplit.subhead,
    // A saved row's own photo, or none: an admin who cleared it gets the
    // plain gradient, not the bootstrap community's photo from code (which
    // put Philadelphia's City Hall on every other community's home).
    desktopHeroImage: toHeroImage(row.desktop_hero_image),
    desktopMapImage: toMapCardPhoto(row.desktop_map_image),
    beforeCandleItems: toBeforeCandleItems(row.before_candle_items),
    rightNowCategories: toRightNowCategories(row.right_now_categories),
    mapZoomRadiusMiles: toZoomRadius(row.map_zoom_radius_miles),
  }
}

// The single settings row, or that community's own defaults if none exists
// yet (a fresh deployment, before the first admin edit). Uncached — reads
// Supabase directly. Used by the admin route (read-after-write consistency,
// same reasoning as categoryStore's listCategoriesUncached) and by
// updateSiteSettings' own merge-before-save below, which would otherwise risk
// merging a patch onto a stale cached snapshot if two saves land close
// together (revalidateTag('max') marks the cache stale but doesn't purge it,
// so a read right after a save can still return the pre-save row).
//
// The fallback used to be a single module-level SITE_SETTINGS_DEFAULTS built
// from community.config.ts (the bootstrap community) — fine while only one
// community existed, but a second community with no site_settings row yet
// would render Philadelphia's name/mission on its own domain until an
// admin saved something. Falls back to the resolved `community` row's own
// branding instead, so an un-configured community reads as itself, empty,
// rather than as someone else's site.
export async function getSiteSettingsUncached(community: string): Promise<SiteSettings> {
  return settingsFrom(await readRow(community), community)
}

async function readRow(community: string): Promise<Row | null> {
  const { data, error } = await getAdminClient()
    .from('site_settings')
    .select('*')
    .eq('community_id', community)
    .maybeSingle()

  if (error) throw new Error(`Failed to load site settings: ${error.message}`)
  return data as Row | null
}

async function settingsFrom(row: Row | null, community: string): Promise<SiteSettings> {
  if (row) return toSettings(row)

  const c = await readCommunity(community)
  const heroSplit = defaultHeroSplit(c.mission)
  return {
    ...SITE_SETTINGS_DEFAULTS,
    name: c.name,
    mission: c.mission,
    desktopHeroHeadline: heroSplit.headline,
    desktopHeroSubhead: heroSplit.subhead,
    // community.config.ts's photo is the bootstrap community's own.
    desktopHeroImage: c.isDefault ? SITE_SETTINGS_DEFAULTS.desktopHeroImage : null,
    desktopMapImage: null,
  }
}

// Same as getSiteSettingsUncached, but cached for the public site.
export async function getSiteSettings(community: string): Promise<SiteSettings> {
  'use cache'
  // communityPagesTag: so the page entries built from it carry it too.
  cacheTag(TAGS.siteSettings(community), communityPagesTag(community))
  cacheLife('days')
  return getSiteSettingsUncached(community)
}

// Merges the given fields into the current settings and upserts the single
// row (creating it on first save). Only the provided keys change.
export async function updateSiteSettings(
  community: string,
  patch: Partial<SiteSettings>,
): Promise<SiteSettings> {
  const row = await readRow(community)
  const current = await settingsFrom(row, community)
  const merged: SiteSettings = { ...current, ...patch }
  // Shabbos shopping's items (migration 067) are written only when they
  // change, so the rest of the settings still save on a database that
  // doesn't have the column yet. Changing them there says what's missing.
  const candleItems: Record<string, unknown> = {}
  if (JSON.stringify(merged.beforeCandleItems) !== JSON.stringify(current.beforeCandleItems)) {
    candleItems.before_candle_items = merged.beforeCandleItems
  }
  // The map card's photo (migration 095) the same way: written only when it
  // changes, so a database without the column still saves everything else.
  const mapPhoto: Record<string, unknown> = {}
  if (JSON.stringify(merged.desktopMapImage) !== JSON.stringify(current.desktopMapImage)) {
    mapPhoto.desktop_map_image = merged.desktopMapImage
  }
  // Right now's choice (migration 098), the same way.
  const rightNow: Record<string, unknown> = {}
  if (JSON.stringify(merged.rightNowCategories) !== JSON.stringify(current.rightNowCategories)) {
    rightNow.right_now_categories = merged.rightNowCategories
  }

  const { data, error } = await getAdminClient()
    .from('site_settings')
    .upsert(
      {
        id: ROW_ID,
        community_id: community,
        name: merged.name,
        hero_title: merged.heroTitle,
        mission: merged.mission,
        logo_url: merged.logoUrl,
        feedback_enabled: merged.feedbackEnabled,
        feedback_heading: merged.feedbackHeading,
        feedback_success_message: merged.feedbackSuccessMessage,
        mobile_tabs: merged.mobileTabs,
        search_placeholder: merged.searchPlaceholder,
        desktop_nav_items: merged.desktopNavItems,
        desktop_subscribe_eyebrow: merged.desktopSubscribeEyebrow,
        desktop_subscribe_heading: merged.desktopSubscribeHeading,
        desktop_hero_headline: merged.desktopHeroHeadline,
        desktop_hero_subhead: merged.desktopHeroSubhead,
        desktop_hero_image: merged.desktopHeroImage,
        ...candleItems,
        ...mapPhoto,
        ...rightNow,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'community_id' },
    )
    .select('*')
    .single()

  if (error) {
    if (Object.keys(candleItems).length > 0 && /before_candle_items/.test(error.message)) {
      throw new MissingCandleItemsColumnError()
    }
    if (Object.keys(mapPhoto).length > 0 && /desktop_map_image/.test(error.message)) {
      throw new MissingMapPhotoColumnError()
    }
    if (Object.keys(rightNow).length > 0 && /right_now_categories/.test(error.message)) {
      throw new MissingRightNowColumnError()
    }
    throw new Error(`Failed to update site settings: ${error.message}`)
  }
  return toSettings(data as Row)
}

/** Shabbos shopping's items were changed on a database without migration
 *  067 (supabase/migrations/20240101000067_today_home.sql). */
export class MissingCandleItemsColumnError extends Error {
  constructor() {
    super('Shabbos shopping’s items aren’t set up on this site yet.')
  }
}

/** The map card's photo was changed on a database without migration 095
 *  (supabase/migrations/20240101000095_map_card_photo.sql). */
export class MissingRightNowColumnError extends Error {
  constructor() {
    super('Choosing what Right now shows isn’t set up on this site yet.')
  }
}

export class MissingMapPhotoColumnError extends Error {
  constructor() {
    super('The map card’s photo isn’t set up on this site yet.')
  }
}
