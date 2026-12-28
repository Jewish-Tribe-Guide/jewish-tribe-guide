// ── A whole draft listing from one thing given (Dec 24) ───────────────────
// The user, Dec 23: "can we put together a whole listing … from the admin
// perspective can this website truly self serve to a point", and Dec 24,
// asked whether to build the screen first: "I'd want to have that full
// functionality since that really is the product". An admin gives a
// website or a name; the place is found on Google, its own site is read,
// and a new place arrives in To do already filled in, each fact saying
// where it came from, a blank left a blank.
//
// This file is the draft's shape and the part that needs no network: what
// kind of place it is, which fields a draft tries to fill, and what an
// admin has to look at (board E2: "3 to look at", the rest folded; the
// user, Dec 24: "Fold them"). The reading is placeDraftRun.ts.
import { hechsherFieldOf, type CategoryConfig, type CategoryField } from '@/lib/categories'

/** Where a fact on a draft came from. */
export type DraftFrom = 'google' | 'site' | 'list' | 'sender'
export type DraftSource = {
  from: DraftFrom
  /** The page's own words that say it, when words do. */
  quote?: string
  /** The page it was read on. */
  url?: string
}

/** Something on a draft an admin should look at before approving. */
export type DraftLook = {
  /** The field's key, or 'place', 'kind', 'logo' for what isn't a field. */
  key: string
  label: string
  /** In a few words: "Not on its site", "One reading of two saw it". */
  why: string
  /** blank: tried and not found. doubt: found, and not surely right. */
  kind: 'blank' | 'doubt'
}

export type PlaceDraft = {
  /** What was given, as given. */
  given: string
  /** By the field's key ('address' and 'phone' for the place's own). */
  sources: Record<string, DraftSource>
  look: DraftLook[]
  /** The pages of its own site its times or hours were read from: on
   *  approval they become the place's sources, read every night
   *  (hoursJobRun.ts, keepPagesRead). */
  pages?: { url: string; job: 'hours' | 'times'; hash?: string; readings?: Record<string, unknown> }[]
  /** A logo found on its site: offered, never taken on its own. */
  logo?: string
  /** Its own words, when it calls itself Messianic (saysMessianic.ts): not
   *  filed as a shul without a person's say. */
  notAShul?: string
  /** What the admin wrote beside it when adding it ("They moved in
   *  June"): theirs to read in To do. No reader is given it. */
  said?: string
}

/** The fields a draft tries to fill, by what each holds. A page's fields
 *  are told by type and `holds`; the three with neither yet (a shul's
 *  denomination and nusach, a food place's short description and
 *  Meat/Dairy) are known by the keys Philly gave them, as the hechsher was
 *  by its key until migration 127. */
export type DraftFields = {
  minyanim: CategoryField | null
  hechsher: CategoryField | null
  denomination: CategoryField | null
  nusach: CategoryField | null
  short: CategoryField | null
  foodType: CategoryField | null
  /** Hours of the page's own kinds (a mikvah's women's, men's, keilim). */
  namedHours: CategoryField[]
}

export function draftFieldsOf(category: Pick<CategoryConfig, 'detailFields'>): DraftFields {
  const fields = category.detailFields
  const by = (key: string, type?: string) => fields.find((f) => f.key === key && (!type || f.type === type)) ?? null
  return {
    minyanim: fields.find((f) => f.type === 'minyanim') ?? null,
    hechsher: hechsherFieldOf(category),
    denomination: by('denomination', 'select'),
    nusach: by('nusach', 'select'),
    short: by('s', 'text'),
    foodType: by('t', 'select'),
    namedHours: fields.filter((f) => f.type === 'hours' && !!f.audienceKey),
  }
}

/** A page of shops, not of places to eat: its counted list of items is
 *  goods ("12 kosher items"), not dishes. By the field, never by the
 *  page's name: an admin can call it anything. */
export function isShopPage(category: Pick<CategoryConfig, 'detailFields'>): boolean {
  const items = category.detailFields.find((f) => f.type === 'tags' && f.showCountInHeader)
  return !!items && (items.countLabel ?? '').trim().toLowerCase().split(/\s+/).at(-1) !== 'dish'
}

/** The page a certified place goes on: one with a hechsher field. With two
 *  (Food and Grocery, Dec 24), a shop goes on the page of shops and
 *  anything else on the other; with one, everything goes on it, as before
 *  ("a bakery or a grocery on it is still one of its places"). The pages
 *  are in the admin's order, so Grocery standing before Food sends no
 *  restaurant to Grocery. */
export function hechsherPage(categories: readonly CategoryConfig[], shop: boolean): CategoryConfig | null {
  const live = categories.filter((c) => c.active !== false && !!hechsherFieldOf(c))
  return live.find((c) => isShopPage(c) === shop) ?? live[0] ?? null
}

/** Whether Google's kinds say a shop that sells food to take home. A
 *  supermarket is one whatever counters it has: Google calls Gourmet
 *  Glatt a supermarket, a bakery and a restaurant, and by its bakery it
 *  was filed with the places to eat (the third Five Towns rehearsal, Dec
 *  25). "Grocery or supermarket" alone, beside a kind of place to eat, is
 *  a takeout with shelves (Seasons Express): somewhere to eat. */
const EATING_TYPES = new Set(['restaurant', 'bakery', 'cafe', 'meal_takeaway', 'meal_delivery'])
export function isShopByGoogle(types: readonly string[]): boolean {
  if (types.includes('supermarket')) return true
  return types.includes('grocery_or_supermarket') && !types.some((t) => EATING_TYPES.has(t))
}

/** Google's kinds for a place that sells food (placeMatch.ts keeps the
 *  same list for matching). */
const FOOD = new Set(['restaurant', 'bakery', 'cafe', 'meal_takeaway', 'meal_delivery', 'food', 'grocery_or_supermarket', 'supermarket'])
/** Whether Google itself calls a place one that sells food, or a shop.
 *  A second witness beside a list's row, for a draft on a page of places
 *  to eat or shop. Looked at across three cities' drafts (Dec 26, 115
 *  places): the only two with neither kind were a summer camp and a
 *  cooking school. It says nothing of a caterer or a distributor: Google
 *  gives both "food" and no more. */
export function sellsFoodByGoogle(types: readonly string[]): boolean {
  return types.some((t) => FOOD.has(t) || t === 'store')
}
const SAYS_MIKVAH = /\bmikva(?:h|os|ot)?\b|\bmikveh\b/i
/** Google files many a shul as a church or just a place of worship
 *  (Mekor Habracha, Dec 24): it's a shul when its own name says so. */
const WORSHIP = new Set(['place_of_worship', 'church'])
const SAYS_SHUL = /\b(?:shul|synagogue|congregation|cong\.|chabad|lubavitch|temple|beth|beit|bais|beis|bnai|b[’']nai|kehill?ah?|kehill?as|minyan|shtiebel|young israel|kollel|khal|k[’']hal|aish|ohr|ohel|anshe[iy]?|adath?|agudath?|agudas|mekor|shaare[iy]?|tiferes|tifereth?)\b/i

/** What a place is, from the place itself (Google's kinds, its name),
 *  never from the page it's put on. */
export type DraftKind = 'shul' | 'food' | 'mikvah'

/** What a place is and the page it belongs on: a synagogue on the page
 *  with minyan times, a food place on the page with a hechsher, a mikvah
 *  on the page with hours of its own kinds. Null when it can't be told:
 *  the admin is asked, and nothing is guessed. Two pages that would do
 *  (Food and Grocery both with a hechsher): the first in the admin's
 *  order. A shul's page is one with times and no hechsher: Philly's Food
 *  page has a minyanim field too, for a restaurant's Mincha. */
export function draftCategory(place: { name: string; types: readonly string[] }, categories: readonly CategoryConfig[]): { kind: DraftKind; category: CategoryConfig } | null {
  const live = categories.filter((c) => c.active !== false)
  const of = (kind: DraftKind, category: CategoryConfig | undefined) => (category ? { kind, category } : null)
  if (SAYS_MIKVAH.test(place.name)) return of('mikvah', live.find((c) => draftFieldsOf(c).namedHours.length > 0 && !draftFieldsOf(c).minyanim))
  if (place.types.includes('synagogue') || (place.types.some((t) => WORSHIP.has(t)) && SAYS_SHUL.test(place.name))) return of('shul', live.find((c) => !!draftFieldsOf(c).minyanim && !draftFieldsOf(c).hechsher) ?? live.find((c) => !!draftFieldsOf(c).minyanim))
  if (place.types.some((t) => FOOD.has(t))) return of('food', hechsherPage(live, isShopByGoogle(place.types)) ?? undefined)
  return null
}

/** The kind a page takes, when the admin says which page: by its fields. */
export function kindOfPage(category: Pick<CategoryConfig, 'detailFields'>): DraftKind | null {
  const f = draftFieldsOf(category)
  if (f.hechsher) return 'food'
  if (f.minyanim) return 'shul'
  if (f.namedHours.length) return 'mikvah'
  return null
}

const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v !== null && v !== undefined && v !== false)

/** What an admin has to look at: each thing the draft tried for and didn't
 *  find (a blank, with why), and each it found and isn't sure of (a
 *  doubt), the doubts first; and how many facts need no look, for "the
 *  other 8". A field the draft never tries for is neither: an empty
 *  Parking note isn't something to check. */
export function draftLook(tried: readonly { key: string; label: string; blankWhy: string }[], details: Record<string, unknown>, doubts: readonly DraftLook[] = []): { look: DraftLook[]; fine: number } {
  const doubted = new Set(doubts.map((d) => d.key))
  const blanks = tried.filter((t) => !has(details[t.key]) && !doubted.has(t.key)).map((t) => ({ key: t.key, label: t.label, why: t.blankWhy, kind: 'blank' as const }))
  const fine = Object.keys(details).filter((k) => has(details[k]) && !doubted.has(k)).length
  return { look: [...doubts, ...blanks], fine }
}

/** The line over a draft (boards E1 and E2). */
export function draftHeadline(look: readonly DraftLook[], fine: number): { text: string; sub: string; clear: boolean } {
  const facts = `${fine} ${fine === 1 ? 'fact' : 'facts'}`
  if (look.length === 0) return { text: 'Nothing to look at', sub: `${facts} · from its site and Google`, clear: true }
  return { text: `${look.length} to look at`, sub: fine > 0 ? `The other ${fine} ${fine === 1 ? 'is' : 'are'} from its site and Google` : 'Nothing else was found', clear: false }
}

/** A page's readings as a draft carries them: the reader's answers by
 *  key, or nothing when it isn't that, or is more than a page's worth. */
const MAX_READINGS_CHARS = 400_000
function keptReadings(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).length) return null
  return JSON.stringify(v).length <= MAX_READINGS_CHARS ? (v as Record<string, unknown>) : null
}

/** A draft as a submission carries it: read back from the payload, or
 *  null when the place came some other way. */
export function readDraft(v: unknown): PlaceDraft | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  if (typeof o.given !== 'string' || !o.sources || typeof o.sources !== 'object' || !Array.isArray(o.look)) return null
  const look = o.look.flatMap((l) => {
    const x = l as Record<string, unknown> | null
    return x && typeof x.key === 'string' && typeof x.label === 'string' && typeof x.why === 'string' && (x.kind === 'blank' || x.kind === 'doubt') ? [{ key: x.key, label: x.label, why: x.why, kind: x.kind } as DraftLook] : []
  })
  const pages = (Array.isArray(o.pages) ? o.pages : []).flatMap((x) => {
    const g = x as Record<string, unknown> | null
    return g && typeof g.url === 'string' && /^https?:\/\//.test(g.url) && (g.job === 'hours' || g.job === 'times') ? [{ url: g.url, job: g.job as 'hours' | 'times', ...(typeof g.hash === 'string' && /^[a-f0-9]{16,}$/.test(g.hash) ? { hash: g.hash } : {}), ...(keptReadings(g.readings) ? { readings: keptReadings(g.readings)! } : {}) }] : []
  })
  return { given: o.given, sources: o.sources as Record<string, DraftSource>, look, ...(pages.length ? { pages } : {}), ...(typeof o.logo === 'string' ? { logo: o.logo } : {}), ...(typeof o.notAShul === 'string' ? { notAShul: o.notAShul } : {}), ...(typeof o.said === 'string' && o.said.trim() ? { said: o.said } : {}) }
}
