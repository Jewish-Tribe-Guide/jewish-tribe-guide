import { conceptCategories, parseAsk, termMatches, termsRequired, words } from './ask'
import { hasBikurCholim, holdsListings, statusFieldOf, statusPages, type CategoryConfig } from './categories'
import type { PlaceType } from './placesAre'

// ── What a home card answers to ──────────────────────────────────────────────
// The home screen's search matches its cards (a category, or the Zmanim
// page) as well as listings: "eruv" finds the Eruv page even though no
// listing says it. Kept out of the card components so the server
// can ask the same question — the admin's missed-searches list re-runs each
// search, and a search the Eruv card answers isn't a gap in the guide.

/** The part of a card the search reads. */
export type SearchableCard = { id?: string; title: string; keywords?: string[]; category?: CategoryConfig }

const HOSPITAL_KEYWORDS = [
  'hospital', 'hospitals', 'about your hospital', 'chaplain', 'rabbi', 'prayer room',
  'prayer space', 'shabbat elevator', 'shabbos elevator', 'kosher cafeteria',
  'jewish doctor', 'medical staff', 'bikur cholim room', 'shabbos accommodations',
  'hup', 'penn', 'university of pennsylvania', 'jefferson', 'chop', 'childrens hospital',
  'temple', 'einstein',
]

const ERUV_KEYWORDS = [
  'eruv', 'carry', 'carrying', 'eruv map', 'eruv status', 'eruv hotline', 'shabbat boundary',
  'techum', 'stroller on shabbos',
]

// Hidden synonyms for the well-known kinds of page: the words people type
// that won't appear in a page's label or description. A page gets a group's
// words when its places are that (Google's types, placesAre.ts), when a
// field it has says so, or when its own name does. Never by its kind or
// address (tracker 111).
const KEYWORD_GROUPS: { names: string[]; placesAre?: PlaceType; has?: (c: CategoryConfig) => boolean; keywords: string[] }[] = [
  { names: ['synagogue', 'synagogues', 'shul', 'shuls'], placesAre: 'synagogue', keywords: ['shul', 'shuls', 'minyan', 'minyanim', 'davening', 'shtiebel', 'beis medrash'] },
  { names: ['mikvah', 'mikveh', 'mikvaot', 'mikvaos'], keywords: ['mikveh', 'mikvaos', 'immersion'] },
  { names: ['grocery', 'groceries'], placesAre: 'grocery', keywords: ['groceries', 'supermarket', 'market', 'food shopping'] },
  { names: ['restaurant', 'restaurants', 'food'], placesAre: 'food', keywords: ['restaurants', 'dining', 'eat out', 'takeout', 'bakery', 'bakeries', 'cafe', 'cafes', 'coffee', 'ice cream', 'dessert', 'sweets', 'donuts', 'pastry', 'bagel'] },
  { names: ['hotel', 'hotels'], placesAre: 'hotel', keywords: ['hotels', 'motel', 'lodging', 'place to stay'] },
  { names: ['whatsapp'], keywords: ['whatsapp', 'group chat', 'community group', 'chat'] },
  { names: ['hospital', 'hospitals'], placesAre: 'hospital', has: hasBikurCholim, keywords: HOSPITAL_KEYWORDS },
  { names: ['eruv', 'eruvs', 'eruvin'], has: (c) => !!statusFieldOf(c), keywords: ERUV_KEYWORDS },
]

function hiddenKeywords(c: CategoryConfig): string[] {
  const named = words(`${c.id.replaceAll('-', ' ')} ${c.label} ${c.pluralLabel}`)
  return KEYWORD_GROUPS.filter((g) => (g.placesAre && c.placesAre?.includes(g.placesAre)) || g.has?.(c) || g.names.some((n) => words(n).every((w) => named.includes(w)))).flatMap((g) => g.keywords)
}

const ZMANIM_KEYWORDS = [
  'zmanim', 'zman', 'candle lighting', 'candles', 'havdalah', 'shabbat times', 'shabbos',
  'shabbat', 'sunset', 'sunrise', 'shkia', 'netz', 'hebrew date', 'davening times', 'shema',
  'mincha', 'maariv', 'shacharis', 'parsha', 'molad',
]

// Words pulled from a category's own label + description, so newly added
// categories are searchable without touching this file.
function labelWords(c: CategoryConfig): string[] {
  return `${c.pluralLabel} ${c.description}`
    .toLowerCase()
    .split(/[^a-z'’]+/)
    .filter((w) => w.length >= 3)
}

export type CategoryCard = SearchableCard & {
  id: string
  category: CategoryConfig
  /** The page it opens: a category's id, or 'zmanim'. */
  view: string
}

/** One card per live category, plus the Zmanim page when the community
 *  has it, in the order categories came in. The Eruv and Hospital pages
 *  are categories like any other, found by what their places and fields
 *  are (trackers 110, 111). */
export function categoryCards(categories: readonly CategoryConfig[]): CategoryCard[] {
  const zmanim = categories.find((c) => c.kind === 'zmanim')
  return [
    ...categories
      .filter((c) => holdsListings(c))
      .map((c) => ({
        id: c.id,
        view: c.id,
        title: c.pluralLabel,
        category: c,
        keywords: [...new Set([...labelWords(c), ...hiddenKeywords(c), c.id.replaceAll('-', ' ')])],
      })),
    ...(zmanim ? [{ id: 'zmanim', view: 'zmanim', title: zmanim.pluralLabel, category: zmanim, keywords: ZMANIM_KEYWORDS }] : []),
  ]
}

/** Does a card match the typed query? Read the same way as the listing
 *  search (see ask.ts): a category card matches when the question names its
 *  kind of place ("where can I eat" → the food card), and any card matches
 *  when its title or hidden keywords hold the question's words. */
export function cardMatches(card: SearchableCard, query: string, categories: readonly CategoryConfig[] = []): boolean {
  const q = parseAsk(query)
  if (!q.raw) return true
  const resolved = q.concepts.map((c) => ({ ...c, ids: conceptCategories(c.concept, categories) }))
  if (card.id && resolved.some(({ ids }) => ids.includes(card.id!))) return true
  // "Is the eruv up" has no words left to look for (see AskQuery.eruv), and
  // a page with a Status field is still the page it's about.
  // Its own category says so when the card carries it; else the categories.
  const hasStatus = card.category ? !!statusFieldOf(card.category) : !!card.id && statusPages(categories).some((c) => c.id === card.id)
  if (q.eruv && hasStatus) return true
  // Likewise "when is candle lighting" and the Zmanim page (AskQuery.times).
  if (q.times && card.id === 'zmanim') return true
  // A kind of place this community has no category for is still a word to
  // look for in titles and keywords. One it does have isn't: "kosher food"
  // means the food card, not every card whose keywords mention food (the
  // grocery card's say "food shopping").
  const terms = [...q.terms, ...resolved.filter(({ ids }) => ids.length === 0).map((c) => c.word)]
  if (terms.length === 0) return false
  const hay = words([card.title, ...(card.keywords ?? [])].join(' '))
  const required = q.partial ? terms.filter((t) => t !== q.partial) : terms
  const matched = required.filter((t) => termMatches(t, hay)).length
  return matched >= termsRequired(required.length) && (required.length > 0 || termMatches(q.partial ?? '', hay, 1))
}
