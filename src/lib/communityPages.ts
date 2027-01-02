import { hechsherFieldOf, holdsListings, type CategoryConfig } from './categories'
import { createCategory, listCategoriesUncached, updateCategory } from './categoryStore'
import { getDefaultCommunity } from './communityStore'
import { createHomeSection, listHomeSectionsUncached, updateHomeSection } from './homeSectionStore'
import { parseListingParts } from './listingParts'
import { includesLine, pageToCopy } from './readyMade'

// Choose your categories (Dec 31, board W2): the ready-made categories a
// community can have, each on or off. They are the default community's, so
// every guide's are alike (the user, Nov 5), and this community's own.
// Turned on, one it hasn't got is copied as the starter pack copies its
// pages, with a tile on the home where the default has it; turned off, it
// is hidden and keeps its places. Server-only.

export type PageChoice = { id: string; label: string; icon: string; on: boolean; /** This community has it already, on or off. */ own: boolean; /** What each place in it shows (readyMade's includesLine). */ line: string }

/** The category as another community starts it: the certifiers a page
 *  offers and its outside link are that city's own (starterPack.ts). */
export function copyForCommunity(c: CategoryConfig): CategoryConfig {
  const hechsher = hechsherFieldOf(c)?.key
  const copy = pageToCopy(c)
  return { ...copy, externalLink: null, detailFields: copy.detailFields.map((f) => (f.key === hechsher ? { ...f, options: [] } : f)) }
}

const pagesOf = (all: readonly CategoryConfig[]) => all.filter((c) => c.kind === 'listing' && holdsListings(c))
const same = (a: Pick<CategoryConfig, 'id' | 'pluralLabel'>, b: Pick<CategoryConfig, 'id' | 'pluralLabel'>) => a.id === b.id || a.pluralLabel.trim().toLowerCase() === b.pluralLabel.trim().toLowerCase()

/** The ones on first, each part by name. */
export function pageChoices(own: readonly CategoryConfig[], ready: readonly CategoryConfig[]): PageChoice[] {
  const mine = pagesOf(own)
  const more = pagesOf(ready).filter((r) => r.active !== false && !mine.some((c) => same(c, r)))
  const choice = (c: CategoryConfig, own: boolean): PageChoice => ({ id: c.id, label: c.pluralLabel || c.label, icon: c.icon, on: own && c.active !== false, own, line: includesLine(c) })
  return [...mine.map((c) => choice(c, true)), ...more.map((c) => choice(c, false))].sort(
    (a, b) => Number(b.on) - Number(a.on) || a.label.localeCompare(b.label),
  )
}

async function readyPages(): Promise<{ slug: string; pages: CategoryConfig[] }> {
  const { slug } = await getDefaultCommunity()
  return { slug, pages: await listCategoriesUncached(slug) }
}

export async function listPageChoices(community: string): Promise<PageChoice[]> {
  const [own, ready] = await Promise.all([listCategoriesUncached(community), readyPages()])
  return pageChoices(own, ready.pages)
}

/** A tile on the home, in the section the default community has it in. */
async function putOnHome(community: string, id: string, from: string): Promise<void> {
  const [mine, theirs] = await Promise.all([listHomeSectionsUncached(community), listHomeSectionsUncached(from)])
  if (mine.some((s) => s.cardIds.includes(id))) return
  const home = theirs.find((s) => s.cardIds.includes(id))
  const at = mine.find((s) => s.kind === 'section' && (!home || s.title.trim().toLowerCase() === home.title.trim().toLowerCase()))
  if (at) await updateHomeSection(community, at.id, { cardIds: [...at.cardIds, id] })
  else await createHomeSection(community, { title: home?.title ?? 'Community', cardIds: [id] })
}

/** Copies a ready-made category this community hasn't got. */
export async function addReadyPage(community: string, source: CategoryConfig, from: string): Promise<CategoryConfig> {
  const c = copyForCommunity(source)
  const made = await createCategory(community, {
    id: c.id,
    label: c.label,
    pluralLabel: c.pluralLabel,
    icon: c.icon,
    description: c.description,
    fields: c.detailFields,
    kind: 'listing',
    hasAddress: c.hasAddress,
    hasPhone: c.hasPhone,
    upvotesEnabled: c.upvotesEnabled,
    capabilities: c.capabilities,
    active: true,
    listingParts: c.listingParts ? parseListingParts(c.listingParts) : undefined,
  })
  await putOnHome(community, made.id, from)
  return made
}

/** The default community's page that `is` it, copied here unless one like
 *  it is here already. Null: no community has one to copy. */
export async function ensureReadyPage(community: string, is: (c: CategoryConfig) => boolean): Promise<CategoryConfig | null> {
  const own = (await listCategoriesUncached(community)).find((c) => c.kind === 'listing' && is(c))
  if (own) return own
  const ready = await readyPages()
  const source = pagesOf(ready.pages).find((c) => c.active !== false && is(c))
  return source ? await addReadyPage(community, source, ready.slug) : null
}

/** One category on or off. False: there is no such category. */
export async function choosePage(community: string, id: string, on: boolean): Promise<boolean> {
  const own = pagesOf(await listCategoriesUncached(community)).find((c) => c.id === id)
  if (own) {
    await updateCategory(community, id, { active: on })
    if (on) await putOnHome(community, id, (await getDefaultCommunity()).slug)
    return true
  }
  if (!on) return true
  const ready = await readyPages()
  const source = pagesOf(ready.pages).find((c) => c.id === id && c.active !== false)
  if (!source) return false
  await addReadyPage(community, source, ready.slug)
  return true
}
