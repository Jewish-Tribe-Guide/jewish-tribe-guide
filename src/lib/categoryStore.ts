import { cacheLife, cacheTag } from 'next/cache'
import { isPlaceKind, PLACE_KIND_INFO, placeKindFromSlug, type PlaceKind } from './placeKinds'
import { TAGS } from './cacheTags'
import { getAdminClient } from './supabase/admin'
import { inOneStep } from './supabase/inOneStep'
import { ERUV_WEBSITE_CREATOR, eruvWebsiteUrl } from './eruvWebsite'
import { readAll } from './readAll'
import { withAskWords } from './askWordStore'
import { placesAreByCategory } from './placesAre'
import { assertUsableSlug, slugify } from './routes'
import { listCampaignBanners } from './campaignBannerStore'
import { activeCampaignCategoryIds } from './campaignBanner'
import { parseGroupBy, type GroupBy } from './listGroups'
import { parseQuestionCard, type QuestionCard } from './questionCards'
import { parseWalkLists, type WalkList } from './walkList'
import { hasListingParts, parseListingParts, type ListingParts } from './listingParts'
import { contactKeysOf } from './eruvFieldTypes'

export { slugify }
import {
  DEFAULT_CATEGORY_ICON,
  statusFieldOf,
  resolveCapabilities,
  type CategoryCapabilities,
  type CategoryConfig,
  type CategoryField,
  type CategoryFormSection,
  type CategoryKind,
} from './categories'

type CategoryRow = {
  id: string
  label: string
  plural_label: string
  icon: string
  description: string
  fields: CategoryField[]
  /** 'listing' or 'zmanim'; before migration 125 also 'eruv', 'map' and
   *  'medical' (rowKind). */
  kind: string
  sort_order: number
  upvotes_enabled: boolean
  has_address: boolean
  has_phone: boolean
  capabilities: Partial<CategoryCapabilities> | null
  external_link_label: string | null
  external_link_url: string | null
  card_image_url: string | null
  // card_text_color went with the home's photo tile it coloured (dropped
  // by migration 114).
  card_band_image_url: string | null
  pin_color: string | null
  icon_image_url: string | null
  active: boolean
  // Optional: undefined on a row read before this column existed (same
  // "not migrated yet" convention as the other nullable columns above),
  // null once migrated but never set, either way meaning "no sections".
  form_sections?: CategoryFormSection[] | null
  // Optional the same way: undefined before migration 059, null once
  // migrated but never set. Either way, one ungrouped list.
  group_by?: unknown
  place_kind?: string | null
  question_card?: unknown
  walk_list?: unknown
  listing_parts?: unknown
}

/** A row's kind as the site has them. Until migration 125 runs, an Eruv
 *  page's row says 'eruv' (it is a page of places like any), and a Map or
 *  medical row is still there (neither is a page): null, left out of lists. */
export function rowKind(kind: string): CategoryKind | null {
  if (kind === 'zmanim') return 'zmanim'
  if (kind === 'map' || kind === 'medical') return null
  return 'listing'
}

const isPage = (row: CategoryRow) => rowKind(row.kind) !== null

function toConfig(row: CategoryRow): CategoryConfig {
  return {
    id: row.id,
    label: row.label,
    pluralLabel: row.plural_label,
    icon: row.icon,
    description: row.description,
    detailFields: row.fields ?? [],
    kind: rowKind(row.kind) ?? 'listing',
    sortOrder: row.sort_order,
    hasAddress: row.has_address !== false,
    hasPhone: row.has_phone !== false,
    upvotesEnabled: !!row.upvotes_enabled,
    capabilities: resolveCapabilities(row.capabilities, row.has_address !== false),
    externalLink:
      row.external_link_label && row.external_link_url
        ? { label: row.external_link_label, url: row.external_link_url }
        : null,
    cardImageUrl: row.card_image_url,
    cardBandImageUrl: row.card_band_image_url,
    pinColor: row.pin_color,
    active: row.active !== false,
    formSections: row.form_sections ?? undefined,
    groupBy: parseGroupBy(row.group_by) ?? undefined,
    questionCard: parseQuestionCard(row.question_card) ?? undefined,
    walkList: parseWalkLists(row.walk_list).length ? parseWalkLists(row.walk_list) : undefined,
    listingParts: hasListingParts(parseListingParts(row.listing_parts)) ? parseListingParts(row.listing_parts) : undefined,
    placeKind: isPlaceKind(row.place_kind) ? row.place_kind : placeKindFromSlug(row.id),
  }
}

// All categories, ordered for the directory index. Uncached — reads Supabase
// directly. Used by admin routes, which need read-after-write consistency
// (revalidateTag('max') only marks the public cache stale; it doesn't purge
// it, so a cached read right after a save can still serve the old row).
export async function listCategoriesUncached(community: string): Promise<CategoryConfig[]> {
  // Ordered alphabetically by the plural label shown on the cards. (The
  // `sort_order` column is still stored so a community can switch to manual
  // ordering later, but for now the directory is purely alphabetical.)
  const { data, error } = await getAdminClient()
    .from('category')
    .select('*')
    .eq('community_id', community)
    .order('plural_label', { ascending: true })

  if (error) throw new Error(`Failed to load categories: ${error.message}`)
  return (data as CategoryRow[]).filter(isPage).map(toConfig)
}

/** Every community's listing pages that are on the site, for Category
 *  pages' ready-made lists (a new page, + Add a field). Uncached, like the
 *  admin's own list. */
export async function listListingPagesEverywhere(): Promise<{ community: string; category: CategoryConfig }[]> {
  const { data, error } = await getAdminClient()
    .from('category')
    .select('*')
    .eq('kind', 'listing')
    .eq('active', true)
    .order('plural_label', { ascending: true })

  if (error) throw new Error(`Failed to load categories: ${error.message}`)
  return (data as (CategoryRow & { community_id: string })[]).map((row) => ({ community: row.community_id, category: toConfig(row) }))
}

// Same as listCategoriesUncached, but cached for the public site — and
// filtered to active categories only. An inactive one is invisible here
// (and everywhere downstream that resolves a category through this
// function: the directory grid, search, sitemap, and direct-URL
// resolution), but still returned by listCategoriesUncached for the admin
// manager to edit and re-activate.
//
// EXCEPT a category with a currently-live campaign banner (see
// campaignBanner.ts's activeCampaignCategoryIds) — that reads as visible
// here too, regardless of its own `active` flag. This is what lets a
// dedicated seasonal category (Sukkahs, say) stay hidden the other eleven
// months without a second admin action: set it inactive once, link a
// campaign banner to it, and its own start/end dates are the only thing
// that ever needs updating again. Also tags this read with
// TAGS.campaignBanners so saving a campaign (not just a category)
// invalidates it — otherwise a brand-new campaign's category would stay
// invisible until this cache expired on its own.
export async function listCategories(community: string): Promise<CategoryConfig[]> {
  'use cache'
  cacheTag(TAGS.categories(community))
  cacheTag(TAGS.campaignBanners(community))
  cacheTag(TAGS.askWords(community))
  // What a page's places are comes from the places (withPlacesAre).
  cacheTag(TAGS.resources(community))
  cacheLife('days')
  const [categories, banners] = await Promise.all([
    listCategoriesUncached(community).then((c) => withPlacesAre(community, c)),
    listCampaignBanners(community),
  ])
  const promoted = activeCampaignCategoryIds(banners, Date.now())
  // With the words taught to the search (askWords.ts), so every search box
  // has them. Only here: the admin's editor reads the uncached categories,
  // and never saves these back onto one.
  return withAskWords(
    community,
    categories.filter((c) => c.active !== false || promoted.has(c.id)),
  )
}

/** The categories with what their places are on them (placesAre.ts),
 *  from Google's types for each approved place. A failed read leaves them
 *  as they are: search then finds a page by its name alone. Only the
 *  public list has it; the admin's editor never saves it back. */
export async function withPlacesAre(community: string, categories: CategoryConfig[]): Promise<CategoryConfig[]> {
  const { data, error } = await readAll<{ category: string; googleTypes: unknown }>((from, to) =>
    getAdminClient()
      .from('resource')
      .select('category, googleTypes:details->googleTypes')
      .eq('community_id', community)
      .eq('status', 'approved')
      .order('id')
      .range(from, to),
  )
  if (error) {
    console.error('[places-are]', error.message)
    return categories
  }
  const byCategory = placesAreByCategory(data)
  return categories.map((c) => {
    const placesAre = byCategory.get(c.id)
    return placesAre ? { ...c, placesAre } : c
  })
}

export async function getCategoryById(community: string, id: string): Promise<CategoryConfig | null> {
  const { data, error } = await getAdminClient()
    .from('category')
    .select('*')
    .eq('community_id', community)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(`Failed to load category: ${error.message}`)
  return data && isPage(data as CategoryRow) ? toConfig(data as CategoryRow) : null
}

// Creates a category, picking a unique slug derived from its label. Returns the
// created config (with its final id). New categories start with no detail fields
// (the owner can add fields later); they render via the generic card renderer.
const KIND_LABELS: Record<CategoryKind, string> = {
  listing: 'category',
  zmanim: 'Zmanim category',
}

// Until migration 088 adds `place_kind`, a kind is only known from the web
// address (placeKindFromSlug), so one the address doesn't say can't be kept.
// Says so, and the address that keeps it (each kind's own name is one),
// instead of the database's words.
function kindNotSavedYet(error: { message: string }, kind: PlaceKind): void {
  if (!/place_kind/.test(error.message)) return
  const { label } = PLACE_KIND_INFO[kind]
  throw new Error(
    kind === 'plain'
      ? `${label} can’t be saved with this web address yet. Change the web address.`
      : `${label} can’t be saved with this web address yet. A web address of “${kind}” keeps it.`,
  )
}

export async function createCategory(community: string, input: {
  label: string
  /** An admin-chosen URL slug (see CategoryEditor's id field) — validated and
   *  used as-is rather than auto-deduped, since silently changing what they
   *  explicitly typed would defeat the point of letting them choose it.
   *  Omitted, the slug is derived from `label` as before (and auto-deduped
   *  with a "-2" suffix on collision), for any caller that doesn't offer the
   *  admin a slug field of its own (e.g. CategoryManager's singleton rows). */
  id?: string
  pluralLabel?: string
  icon?: string
  description?: string
  fields?: CategoryField[]
  kind?: CategoryKind
  sortOrder?: number
  hasAddress?: boolean
  hasPhone?: boolean
  upvotesEnabled?: boolean
  capabilities?: Partial<CategoryCapabilities>
  externalLink?: { label: string; url: string } | null
  cardImageUrl?: string | null
  cardBandImageUrl?: string | null
  pinColor?: string | null
  active?: boolean
  /** Saved only when given, which the editor does only when it differs from
   *  what the slug implies, so creating a category works on a database
   *  without migration 088. */
  placeKind?: PlaceKind
  /** A page copied from another community's keeps its boxes (readyMade.ts).
   *  Saved only when there are any, so creating works without migration 066. */
  listingParts?: ListingParts | null
}): Promise<CategoryConfig> {
  const supabase = getAdminClient()
  const kind = input.kind ?? 'listing'

  // Only a listing category's slug comes from an admin freely typing a label —
  // Map/Zmanim/Eruv are created with a fixed label from siteScreens.ts,
  // and one of those, 'Zmanim', legitimately slugifies to the reserved word
  // 'zmanim' (it IS the category that reserved word exists for — see
  // FIXED_VIEW_KINDS in routes.ts). Guarding every kind here would block that
  // singleton from ever being created.
  let id: string
  if (input.id) {
    id = slugify(input.id) || input.id
    if (kind === 'listing') assertUsableSlug(id)
    const { data } = await supabase.from('category').select('id').eq('community_id', community).eq('id', id).maybeSingle()
    if (data) throw new Error(`"${id}" is already used by another category.`)
  } else {
    const base = slugify(input.label) || 'category'
    if (kind === 'listing') assertUsableSlug(base)

    // Ensure a unique id within this community — the same slug is a separate
    // row in another community (composite primary key), so the uniqueness
    // check has to be scoped the same way or it'd wrongly refuse (or wrongly
    // allow) a slug based on what a DIFFERENT community already has.
    id = base
    for (let n = 2; ; n++) {
      const { data } = await supabase
        .from('category')
        .select('id')
        .eq('community_id', community)
        .eq('id', id)
        .maybeSingle()
      if (!data) break
      id = `${base}-${n}`
    }
  }

  const row = {
    id,
    community_id: community,
    label: input.label.trim(),
    plural_label: (input.pluralLabel || input.label).trim(),
    icon: input.icon?.trim() || DEFAULT_CATEGORY_ICON,
    description: input.description?.trim() || '',
    fields: input.fields ?? [],
    kind,
    sort_order: input.sortOrder ?? 100,
    has_address: input.hasAddress ?? true,
    has_phone: input.hasPhone ?? true,
    upvotes_enabled: !!input.upvotesEnabled,
    capabilities: input.capabilities ?? {},
    external_link_label: input.externalLink?.label ?? null,
    external_link_url: input.externalLink?.url ?? null,
    card_image_url: input.cardImageUrl?.trim() || null,
    card_band_image_url: input.cardBandImageUrl?.trim() || null,
    pin_color: input.pinColor?.trim() || null,
    active: input.active ?? true,
    ...(input.placeKind && { place_kind: input.placeKind }),
    ...(input.listingParts && hasListingParts(input.listingParts) && { listing_parts: input.listingParts }),
  }

  const { data, error } = await supabase.from('category').insert(row).select('*').single()
  if (error) {
    // A Map/Zmanim row already exists (category_kind_singleton) — surface a
    // friendly message instead of the raw constraint-violation text.
    if (error.code === '23505' && kind !== 'listing') {
      throw new Error(`A ${KIND_LABELS[kind]} already exists.`)
    }
    if (input.placeKind) kindNotSavedYet(error, input.placeKind)
    throw new Error(`Failed to create category: ${error.message}`)
  }
  return toConfig(data as CategoryRow)
}

// Updates an existing category's presentation, fields, and capabilities. Only
// the provided keys are changed. The slug (`id`) never is: it's the
// category's address, and other rows name it.
export async function updateCategory(
  community: string,
  id: string,
  patch: {
    label?: string
    pluralLabel?: string
    icon?: string
    description?: string
    fields?: CategoryField[]
    sortOrder?: number
    hasAddress?: boolean
    hasPhone?: boolean
    upvotesEnabled?: boolean
    capabilities?: Partial<CategoryCapabilities>
    externalLink?: { label: string; url: string } | null
    cardImageUrl?: string | null
    cardBandImageUrl?: string | null
    pinColor?: string | null
    active?: boolean
    formSections?: CategoryFormSection[] | null
    groupBy?: GroupBy | null
    questionCard?: QuestionCard | null
    walkList?: WalkList[] | null
    listingParts?: ListingParts | null
    placeKind?: PlaceKind
  },
): Promise<CategoryConfig | null> {
  const supabase = getAdminClient()

  const row: Record<string, unknown> = {}
  if (patch.label !== undefined) row.label = patch.label.trim()
  if (patch.pluralLabel !== undefined) row.plural_label = patch.pluralLabel.trim()
  if (patch.icon !== undefined) row.icon = patch.icon.trim() || DEFAULT_CATEGORY_ICON
  if (patch.description !== undefined) row.description = patch.description.trim()
  if (patch.fields !== undefined) row.fields = patch.fields
  if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder
  if (patch.hasAddress !== undefined) row.has_address = !!patch.hasAddress
  if (patch.hasPhone !== undefined) row.has_phone = !!patch.hasPhone
  if (patch.upvotesEnabled !== undefined) row.upvotes_enabled = !!patch.upvotesEnabled
  if (patch.capabilities !== undefined) row.capabilities = patch.capabilities
  if (patch.active !== undefined) row.active = !!patch.active
  if (patch.externalLink !== undefined) {
    row.external_link_label = patch.externalLink?.label ?? null
    row.external_link_url = patch.externalLink?.url ?? null
  }
  if (patch.cardImageUrl !== undefined) row.card_image_url = patch.cardImageUrl?.trim() || null
  if (patch.cardBandImageUrl !== undefined) row.card_band_image_url = patch.cardBandImageUrl?.trim() || null
  if (patch.pinColor !== undefined) row.pin_color = patch.pinColor?.trim() || null
  if (patch.formSections !== undefined) row.form_sections = patch.formSections
  // Only sent when the admin changed it, so every other save keeps working
  // on a database that doesn't have the column yet (migration 059).
  if (patch.groupBy !== undefined) row.group_by = patch.groupBy
  // The same, for migration 060.
  if (patch.questionCard !== undefined) row.question_card = patch.questionCard
  // And for migration 061.
  if (patch.walkList !== undefined) row.walk_list = patch.walkList?.length ? patch.walkList : null
  // And for migration 066.
  // And for migration 088.
  if (patch.placeKind !== undefined) row.place_kind = patch.placeKind
  if (patch.listingParts !== undefined) row.listing_parts = patch.listingParts && hasListingParts(patch.listingParts) ? patch.listingParts : null

  // Scoped by community as well as id — the composite primary key means a
  // second community's identically-slugged category is a different row, and
  // an update aimed at one must never be able to hit the other.
  if (Object.keys(row).length === 0) return getCategoryById(community, id)

  const { data, error } = await supabase
    .from('category')
    .update(row)
    .eq('community_id', community)
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) {
    if (patch.placeKind) kindNotSavedYet(error, patch.placeKind)
    throw new Error(`Failed to update category: ${error.message}`)
  }
  return data ? toConfig(data as CategoryRow) : null
}

// Permanently deletes a category and every listing in it. Listings are removed
// first (resource.category has no DB cascade), then the category row. Votes
// cascade from the resource delete. Returns how many listings were removed so
// the caller can confirm the scope of the deletion.
/** What deleting a category takes with it: its listings, and for the Eruv
 *  category the watches on its eruvim's websites, which the eruv watch
 *  keeps under its own name rather than on a listing (the user, Nov 4:
 *  "Eruv should be able to be deleted as a category"). The eruvim are its
 *  listings (tracker 110, Nov 30). */
export type CategoryDeleteCounts = { listings: number; watches: number }

/** The website watches that go with a page: the status watch's own
 *  (eruvWebsite.ts) on its places' websites, for a page with a Status
 *  field, and only those no other page's place shares. */
async function pageWatchIds(community: string, id: string): Promise<string[]> {
  const supabase = getAdminClient()
  const { data: rows } = await supabase.from('category').select('*').eq('community_id', community)
  const pages = ((rows ?? []) as CategoryRow[]).map(toConfig)
  const page = pages.find((c) => c.id === id)
  if (!page || !statusFieldOf(page)) return []
  // Each place's website is in its own page's Website field, whatever it's keyed.
  const websiteKey = new Map(pages.map((c) => [c.id, contactKeysOf(c.detailFields).website]))
  const { data: places } = await readAll<{ category: string; details: Record<string, unknown> | null }>((from, to) =>
    supabase.from('resource').select('id, category, details').eq('community_id', community).order('id').range(from, to))
  const websiteOf = (p: { category: string; details: Record<string, unknown> | null }) => {
    const v = p.details?.[websiteKey.get(p.category) ?? '']
    return typeof v === 'string' ? v : null
  }
  const sites = (on: boolean) =>
    new Set(places.filter((p) => (p.category === id) === on).map((p) => eruvWebsiteUrl(websiteOf(p))).filter((u): u is string => !!u))
  const mine = sites(true)
  const others = sites(false)
  const { data: watches } = await readAll<{ id: string; url: string }>((from, to) =>
    supabase.from('watch').select('id, url').eq('community_id', community).eq('created_by', ERUV_WEBSITE_CREATOR).order('id').range(from, to))
  return watches.filter((w) => mine.has(w.url) && !others.has(w.url)).map((w) => w.id)
}

async function listingCount(community: string, id: string): Promise<number> {
  const { count } = await getAdminClient().from('resource').select('id', { count: 'exact', head: true }).eq('community_id', community).eq('category', id)
  return count ?? 0
}

/** The counts alone, for the confirm. Deletes nothing. */
export async function categoryDeleteCounts(community: string, id: string): Promise<CategoryDeleteCounts> {
  return { listings: await listingCount(community, id), watches: (await pageWatchIds(community, id)).length }
}

export async function deleteCategory(community: string, id: string): Promise<CategoryDeleteCounts> {
  const supabase = getAdminClient()
  // Its website watches first, by id: delete_category's p_eruv took every
  // one the status watch made, another page's included.
  const watchIds = await pageWatchIds(community, id)
  const counts = { listings: await listingCount(community, id), watches: watchIds.length }
  if (watchIds.length) {
    const { error: watchErr } = await supabase.from('watch').delete().in('id', watchIds)
    if (watchErr) throw new Error(`Failed to delete the page's watches: ${watchErr.message}`)
  }
  if (await inOneStep('delete_category', { p_community: community, p_id: id, p_eruv: false, p_watch_creator: ERUV_WEBSITE_CREATOR }, 'Failed to delete category')) return counts

  // Without migration 109: one table at a time.

  // Scoped by community: `resource.category` is a plain text column (not a
  // foreign key into the composite category key), so an unscoped delete here
  // would remove every community's listings that happen to share this slug.
  const { error: resErr } = await supabase
    .from('resource')
    .delete()
    .eq('community_id', community)
    .eq('category', id)
  if (resErr) throw new Error(`Failed to delete the category's listings: ${resErr.message}`)

  const { error: catErr } = await supabase
    .from('category')
    .delete()
    .eq('community_id', community)
    .eq('id', id)
  if (catErr) throw new Error(`Failed to delete category: ${catErr.message}`)

  return counts
}
