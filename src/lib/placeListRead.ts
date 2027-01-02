import { listPlacesAbout, looksLikeList } from './listHandRules'
import { listFoodTypes } from './kosherListFood'
import { joinPieces, listPieces, ownPeopleOnly, pieceIntro, readWhole } from './listPieces'
import { markUnsaid } from './listGuide'
import type { ListOf } from './listOf'
import { DEFAULT_READER_MODEL } from './readQuestion'
import { sameSpot, streetNumber } from './placeMatch'

// ── A list of places, read off its page (Dec 24) ──────────────────────────
// The reader the trials judged on certifiers' lists in other cities
// (scripts/trial/kosherLists.mts, Dec 21-23), moved here so the Add box can
// take a list (placeDraftRun.ts). The user: "A list is a list of places."
// The page is cut into pieces a reading can hold (listPieces.ts) and each
// is read by the AI; then code keeps only what the page's own words bear
// out: a name that isn't in the page's words is dropped, Meat/Dairy only
// as the page's words for the place say it (kosherListFood.ts), a place the
// list says is no longer certified or that serves only its own people is
// left out. Nothing here saves anything. Server-only.

export type ListedPlace = {
  name: string
  address?: string
  /** The list's own page for it, when its name is a link there: put on
   *  by code from the page's links, never by the reader (withListLinks). */
  link?: string
  /** Its phone as the list gives it: what tells a place under another
   *  spelling or street number is the same one (placeListWatch.ts). */
  phone?: string
  city?: string
  state?: string
  kind?: string
  notes?: string
  agency?: string
  store_type?: string
  /** Each of Meat, Dairy and Parve the list says it is (kosherListFood.ts). */
  food_types?: string[]
  all_kosher?: boolean | null
  not_kosher?: string
  /** The page's own words for it, copied: checked against the page before
   *  a draft is given them (listCaveat). */
  not_kosher_quote?: string
  still_certified?: boolean | null
  own_people_only?: boolean | null
  /** A shop the page says isn't certified, or only sells some kosher food,
   *  with the page's own words for it. A community's page of where to buy
   *  kosher names those beside the certified places (Omaha's, Rhode
   *  Island's and Austin's, Dec 31: a supermarket called "a NON-Certified
   *  store" was drafted under the certifier's name). */
  only_carries?: boolean | null
  only_carries_quote?: string
  /** The institution whose own dining hall or café this is, in the page's
   *  words: who can buy a meal there, the list doesn't say and the reader
   *  can't tell, so the draft asks the admin (the owner, Dec 26: "I would
   *  if it's public but I think it's hard to know if it is"). */
  host?: string
  /** Set here, never read off the page: of two readings, one took it for
   *  not a place to go (a maker, a supplier, an institution's own kitchen)
   *  and one for a place. Can't tell, so the draft asks (mergeListReads). */
  toGoUnsure?: boolean
  /** Set here, never read off the row: the guide's page it is for, on a
   *  list of places (listOf.ts). */
  page?: string
  /** Set here, never read off the row: the page is a guide as well as its
   *  owner's list, and doesn't say its owner certifies this one
   *  (listGuide.ts). It is given no certifier, and the admin is asked. */
  unsaid?: boolean
}

// A listing's own choices, as Philly's food page has them (Dec 21).
const STORE_TYPES = ['Restaurant', 'Bakery', 'Ice Cream & Treats', 'Catering', 'Scheduled Deliveries', 'Food Truck']
const FOOD_TYPES = ['Meat', 'Dairy', 'Parve']

const KOSHER_LIST = `You are reading part of a kosher certification agency's own web page or PDF: its list of the places it certifies (restaurants, bakeries, caterers, stores, takeout, food trucks, factories, and so on).`
/** Any other list (listOf.ts). Told it was a certifier's, the reader
 *  answered that a page of 25 cemeteries names no place, three times in
 *  four (Jan 2). */
const PLACES_LIST = `You are reading part of a web page or PDF that lists places: a community's directory, or a list of one kind of place (shuls, mikvahs, schools, cemeteries, shops, agencies, and so on). It is not a kosher certifier's list: whatever is asked below about kosher status applies only to a place that sells food, and is blank for any other.`

/** What the reader is asked of a list: the same of every list, but for
 *  what it is told the list is. */
export const listPrompt = (of: ListOf) => LIST_PROMPT.replace(KOSHER_LIST, () => (of === 'kosher' ? KOSHER_LIST : PLACES_LIST))

export const LIST_PROMPT = `${KOSHER_LIST}

List every place in this part, exactly as the page gives it. For each:
- name: the place's name as the page spells it
- address: the street address as given, or "" if none
- phone: its phone number as given, or ""
- city: the city or town as given, or ""
- state: the state, province or country as given, or ""
- kind: what the page calls it (Restaurant, Bakery, Caterer, Manufacturing facility…); when the page says nothing of the place itself, the heading it is listed under (Caterers, Groceries, Miscellaneous); else ""
- notes: anything the page says about its kosher status (Meat, Dairy, Pareve, Pas Yisroel, Cholov Yisroel, "bar drinks not supervised", closed for renovation…), in few words, or ""
- agency: the agency the page says supervises it, only if this page names an agency per place, else ""
- store_type: one of ${STORE_TYPES.map((t) => `"${t}"`).join(', ')}, only if the page's words for the place plainly say it; a grocery, a supermarket, a factory or a product is none of these, so ""
- food_types: each of ${FOOD_TYPES.map((t) => `"${t}"`).join(', ')} the page says the place is: meat (fleishig, glatt), dairy (milchig) or pareve. A place can be more than one: a place with two parts has both ("Deli – Glatt Kosher / Bakery – Pareve" is Meat and Parve), and a grocery the page calls meat, dairy and pareve is all three. Only what the place is: not what one thing it sells is ("baked goods are parve") or what can be asked for ("Cholov Yisroel on request"); [] if the page doesn't say
- all_kosher: false if the page says something there isn't under the supervision (the bar, drinks, some dishes, one location), or lists only a department of a store, by its own words or by its heading (stores under "Store Bakeries": only their bakeries are listed); true only if it says everything is; else null
- not_kosher: what the page says isn't under the supervision, in few words, or ""
- not_kosher_quote: the page's own words that say so (for a department, the words or the heading that name it: "Store Bakeries"), copied exactly as the page writes them, one sentence or phrase and no more, or ""
- still_certified: false if the page says the place is no longer certified, closed, or its certification was withdrawn; else null
- host: when the place is a dining hall, café, eatery or food counter that belongs to an institution and serves it (a university's or college's, a Hillel's, a school's, a community centre's, a museum's, a hospital's), the institution, in the page's own words ("University of Pennsylvania", "Temple Hillel"); "" for a business of its own, also one in a mall or a rented space, and "" when the page says it is open to the public
- own_people_only: true if the page's words (its name, kind, notes, or the heading it sits under) show it is not somewhere a member of the public goes to eat or to shop. Two sorts. (1) It makes, packs or supplies: a factory, a manufacturer, a bottler, a maker of a product ("Tofu bearing a symbol", "products with symbol only"), a wholesaler, a distributor or a supplier to other businesses. (2) It feeds the people of an institution: a shul's, school's, camp's or retreat centre's kitchen, a nursing home's, home for the aged's or hospital's, a meal or food program, a hotel listed for its kosher events or catering programme and not for a restaurant of its own. false if it's a place anyone can buy food from: a restaurant, takeout, bakery, ice cream or doughnut shop, store, supermarket, grocery, butcher, fish store, caterer, a café or dining hall on a campus, at a Hillel or in a shul that sells meals to visitors. A word in its name ("Factory", "Kitchen", "Products") or a list's label ("Cafe", "Restaurant") is not enough to say true: a pretzel shop called a "Pretzel Factory" and a bistro called a "Factory" sell to anyone. A kitchen in a shul, school, camp or other institution ("Kosher Kitchen @ Congregation …") is true unless the page says it sells meals to visitors; a dining hall or café is not a kitchen; null if the words don't tell
- only_carries: true only if the page's own words for the place say it is an ordinary store where nothing is certified but the packaged goods it stocks: it calls the store not certified ("a NON-certified store that carries many certified items"), or all it says is that kosher goods are sold there ("carries fresh Empire chicken", "has a small kosher section", "kosher meat and wine selection" of a general supermarket). false if anything is baked, cooked or prepared kosher there, or if the place or a department of it is certified (a kosher bakery, deli or sushi counter inside a supermarket, however many groceries it also stocks; a kosher grocery); null if the page doesn't say which, as for a store a certifier lists with no such words
- only_carries_quote: when only_carries is true, the page's own words that say so, copied exactly as the page writes them, one phrase, or ""

Two branches of one chain are two places. A heading, a menu item, a product, a person or a rabbi is not a place. Never add a place the text doesn't name, and never fill a field from what you know: only from these words.

A heading applies to every place under it until the next heading of its kind: places under "No longer certified" are still_certified false, places under "Dairy" are Dairy, places under a town's name are in that town. A part after the first may begin by telling you the heading the part before ended under, and showing that part's last lines again: use the heading, and follow what it says about those lines.

Also give stated_count if the page says how many places it lists ("Showing 76 of 76"), and updated if it gives a date the list was updated or printed; else null. And heading_at_end: the heading or headings the last place of this part sits under, as the page writes them ("Restaurants — Dairy", "No longer certified"), or "" if it sits under none.

Answer as JSON: {"places":[...],"stated_count":null,"updated":null,"heading_at_end":""}`

type Reading = { places: ListedPlace[]; stated_count?: number | null; heading_at_end?: string | null }
type Opts = { apiKey: string; model?: string; fetchImpl?: typeof fetch; /** What the list is of; a certifier's unless said. */ of?: ListOf }

async function readPiece(who: string, url: string, text: string, n: number, of: number, intro: string, { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch, of: what = 'kosher' }: Opts): Promise<Reading> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: listPrompt(what) },
        { role: 'user', content: `${who}'s list, ${url}. Part ${n} of ${of}:\n\n${intro ? `${intro}\n` : ''}${text}` },
      ],
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  const raw = JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as Reading
  const read = Array.isArray(raw.places) ? raw.places.filter((p) => p && typeof p.name === 'string' && p.name.trim()) : []
  // Meat, Dairy or Parve only as the page's own words for the place say
  // it: the AI's answer alone is never kept.
  const names = read.map((p) => p.name)
  return { places: read.map((p) => ({ ...p, food_types: listFoodTypes(p, text, names).value })), stated_count: raw.stated_count ?? null, heading_at_end: typeof raw.heading_at_end === 'string' ? raw.heading_at_end : null }
}

/** Letters and digits only, for finding a name in the page's words. */
const bare = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

/** Whether the page says a place is a shop that only sells some kosher
 *  food: the reader's answer, kept only with words the page has. */
const onlyCarries = (p: ListedPlace, words: string) => p.only_carries === true && bare(p.only_carries_quote ?? '').length >= 6 && words.includes(bare(p.only_carries_quote ?? ''))

export type ListRead = {
  places: ListedPlace[]
  /** Whether every piece was read and the count agrees with the page's own. */
  whole: boolean
  /** Left out by rule: no longer certified, serving only its own people, or
   *  a shop that only sells some kosher food. */
  leftOut: number
  /** Their names: what the reading took for not a place to go, or no
   *  longer certified. For the exam, and for saying what was left out. */
  leftOutNames?: string[]
  /** Those of them the list still names and the reading took for not a
   *  place to go: on the list all the same, so a guide place among them
   *  hasn't left it (placeListRun.ts). */
  namedNotToGo?: string[]
  /** Every row either reading gave, as it came, before anything is joined
   *  or left out: what rule 1 is asked of (listRules.ts). */
  rows?: { name: string; address?: string }[]
  /** The same, each with its address: two branches of a chain are two
   *  places, and one left out while the other is kept is still said. */
  notToGoRows?: { name: string; address?: string }[]
  /** Those the list says are no longer certified. */
  lapsed?: string[]
  /** Names the reading gave that the page's words don't have: dropped. */
  notOnPage: number
}

/** The places a list's page names. `who`: whose list it is, for the
 *  reader. A piece that fails is skipped, and the reading says it isn't
 *  the whole list. */
export async function readPlaceList(who: string, url: string, text: string, opts: Opts): Promise<ListRead> {
  const parts = listPieces(text)
  const byPart: ListedPlace[][] = []
  let stated: number | null = null
  let failed = 0
  let heading: string | null = null
  for (const [i, part] of parts.entries()) {
    try {
      const r = await readPiece(who, url, part.text, i + 1, parts.length, pieceIntro(part, heading), opts)
      byPart.push(r.places)
      heading = r.heading_at_end ?? null
      stated ??= r.stated_count ?? null
    } catch {
      failed++
      // The part after a failed one starts with no heading known.
      heading = null
      byPart.push([])
    }
  }
  const all = joinPieces(byPart)
  const words = bare(text)
  // What makes a place not one to go to eat or shop leaves a certifier's
  // list only: a school or a nursing home is what another list is of.
  const kosher = (opts.of ?? 'kosher') === 'kosher'
  const dropped = all.filter((p) => p.still_certified === false || (kosher && (ownPeopleOnly(p) || onlyCarries(p, words))))
  const kept = all.filter((p) => !dropped.includes(p))
  // A host is the page's own words, or it isn't given.
  const places = kept.filter((p) => words.includes(bare(p.name))).map(({ toGoUnsure: _never, unsaid: _nor, ...p }) => p).map((p) => (p.host?.trim() && !words.includes(bare(p.host)) ? { ...p, host: '' } : p))
  const rows = byPart.flat().filter((p) => words.includes(bare(p.name))).map((p) => ({ name: p.name, ...(p.address?.trim() ? { address: p.address } : {}) }))
  const lapsed = dropped.filter((p) => p.still_certified === false && words.includes(bare(p.name))).map((p) => p.name)
  return { rows, ...(lapsed.length ? { lapsed } : {}), places, whole: readWhole({ piecesFailed: failed, places: all.length, rows: byPart.reduce((n, part) => n + part.length, 0), statedCount: stated }).whole, leftOut: dropped.length, leftOutNames: dropped.map((p) => p.name), notToGoRows: dropped.filter((p) => p.still_certified !== false && words.includes(bare(p.name))).map((p) => ({ name: p.name, ...(p.address?.trim() ? { address: p.address } : {}) })), namedNotToGo: dropped.filter((p) => p.still_certified !== false && words.includes(bare(p.name))).map((p) => p.name), notOnPage: kept.length - places.length }
}

/** Two readings of one list as one: every place either gave, and for a
 *  place both gave, what one left blank filled from the other. The reader
 *  is asked afresh each time and can pass over a line or a phone number
 *  (Dec 25: 48 of a list's 51 one time, a phone given one run and not the
 *  next); a place is on the page whichever reading saw it, since every
 *  name is checked against the page's own words before it is kept. */
export function mergeListReads(a: ListRead, b: ListRead): ListRead {
  const key = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
  // One place is one name at one street number, as where a list's pieces are
  // joined (listPieces.ts). By name alone until Dec 31: a list that writes
  // two branches of a chain alike lost the second, with nothing said
  // (Minneapolis: 22 rows in every reading, 20 once two were made one).
  const out: ListedPlace[] = []
  const twoSpots = (x: ListedPlace, y: ListedPlace) => !!streetNumber(x.address ?? '') && !!streetNumber(y.address ?? '') && !sameSpot(x.address ?? '', y.address ?? '')
  for (const p of [...a.places, ...b.places]) {
    const had = out.find((q) => key(q.name) === key(p.name) && !twoSpots(q, p))
    if (!had) {
      out.push({ ...p })
      continue
    }
    for (const [k, v] of Object.entries(p)) {
      const cur = (had as Record<string, unknown>)[k]
      if ((cur === undefined || cur === null || cur === '') && v !== undefined && v !== null && v !== '') (had as Record<string, unknown>)[k] = v
    }
  }
  // One reading kept it and the other left it out as not a place to go:
  // kept, and said to be in doubt (Washington, Dec 26: a camp and a
  // produce distributor were drafted as any restaurant on the nights one
  // reading of two kept them).
  const outOnce = [...(a.notToGoRows ?? []), ...(b.notToGoRows ?? [])]
  for (const p of out) if (outOnce.some((r) => key(r.name) === key(p.name) && !twoSpots(r, p))) p.toGoUnsure = true
  // Those no reading kept, at their own address (St. Louis, Dec 31: one
  // Schnucks was left out and three kept, and nothing said so).
  const notToGoRows = outOnce.filter((r, i) => !out.some((p) => key(p.name) === key(r.name) && !twoSpots(r, p)) && outOnce.findIndex((q) => key(q.name) === key(r.name) && !twoSpots(q, r)) === i)
  // Left out only when both readings left it out: one that either kept is a place.
  const leftOutNames = (a.leftOutNames ?? []).filter((n) => (b.leftOutNames ?? []).some((m) => key(m) === key(n)) && !out.some((p) => key(p.name) === key(n)))
  // Named by the list, whichever reading left it out: either is enough to know it is there.
  const namedNotToGo = [...new Set([...(a.namedNotToGo ?? []), ...(b.namedNotToGo ?? [])])]
  const lapsed = [...new Set([...(a.lapsed ?? []), ...(b.lapsed ?? [])])].filter((n) => !out.some((p) => key(p.name) === key(n)))
  const rows = [...(a.rows ?? []), ...(b.rows ?? [])]
  return { ...a, ...(rows.length ? { rows } : {}), lapsed: lapsed.length ? lapsed : undefined, places: out, whole: a.whole || b.whole, leftOut: Math.min(a.leftOut, b.leftOut), leftOutNames, namedNotToGo, notToGoRows, notOnPage: Math.min(a.notOnPage, b.notOnPage) }
}

/** A list read twice and made one (mergeListReads), then asked whether its
 *  page is its owner's word for each place on it (listGuide.ts). */
export async function readPlaceListTwice(who: string, url: string, text: string, opts: Opts): Promise<ListRead> {
  const [a, b] = await Promise.all([readPlaceList(who, url, text, opts), readPlaceList(who, url, text, opts)])
  const both = mergeListReads(a, b)
  // Whose word it is that a place is kosher is asked of a certifier's list.
  return (opts.of ?? 'kosher') === 'kosher' ? markUnsaid(both, who, url, text, opts) : both
}

export { listPlacesAbout, looksLikeList }
