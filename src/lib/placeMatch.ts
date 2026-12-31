// ── Which of Google's places a list's line means (Dec 22) ───────────────────
// A kosher agency's list names a place its own way; Google's text search
// gives up to twenty. These are the rules for taking one, or leaving it to
// a person. They began inside the trial (scripts/trial/kosherGoogle.mts) and
// moved here after a review found what they let through:
//
// - any place at the same street number was taken, on any street, whatever
//   its name (Seed + Mill became "The Little One"; Kosher Experience became
//   the ShopRite it is inside);
// - a counter inside a store became the store (Whole Foods' fish counter,
//   GIANT's bakery);
// - one branch of a chain was taken by its shared website (Spicy Moon);
// - a place Google says has closed for good was still taken (Kilwins);
// - "somewhere to buy food" was any kind with "store" or "bar" in it, so a
//   barber shop or a book store passed;
// - "Route 9" read as street number 9, "Suite 200, 45 Main St" as 200.
//
// Nothing here asks Google or reads a page: the caller brings the list's
// line and Google's places, and gets back the place or why it waits.

export type ListLine = {
  name: string
  /** The address to match on: the list's own, or the one its link gave. */
  address: string
  /** What the list plainly calls it ("Bakery"), if it does. */
  storeType?: string
  /** The place's own website, when the list links one. */
  website?: string
  /** The place's own phone, as the list prints it beside its name: used
   *  only to tell that Google's place is this one, never kept or shown
   *  (the user, Dec 23: "I like the phone idea"). */
  phone?: string
}

export type GooglePlace = { placeId: string; name: string; address: string; status: string; types: string[]; phone?: string }

export type Choice = {
  place: GooglePlace | null
  /** How it was matched, or "waits for a person: why". */
  how: string
  /** What a person would choose among, when it waits. */
  offered: GooglePlace[]
}

const ORDINALS: Record<string, string> = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th', tenth: '10th' }

/** The address with what isn't a street number taken out: a suite, unit or
 *  floor, a numbered road ("Rt 9", "US-9", "PA-183"), a ZIP after a state,
 *  a numbered street's own number ("8th Avenue"). */
function withoutOtherNumbers(a: string): string {
  return a
    .replace(/\b(?:suite|ste|unit|apt|apartment|floor|fl|bldg|building|room|rm|lot|space|stall)\b\.?\s*#?\s*[a-z]?\d+[a-z]?/gi, ' ')
    .replace(/#\s*\d+[a-z]?/gi, ' ')
    .replace(/\b(?:rt|rte|route|hwy|highway|interstate|sr|cr)\b\.?\s*-?\s*\d+/gi, ' ')
    .replace(/\b(?:us|i|[a-z]{2})-\d+\b/gi, ' ')
    .replace(/\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/g, '$1')
    .replace(/\b\d+(?:st|nd|rd|th)\b/gi, ' ')
}

/** A street number, or null. Queens' "80-02" (up to three digits, a dash,
 *  two) and a map pin's "8002" are one; "4032-34" is a range, read as 4032. */
export function streetNumber(address: string): string | null {
  const m = withoutOtherNumbers(address).match(/\b(\d+)(?:-(\d+))?[a-z]?\b/i)
  return !m ? null : m[2] && m[1].length <= 3 && m[2].length === 2 ? m[1] + m[2] : m[1]
}

const DIRECTION = new Set('n s e w ne nw se sw north south east west northeast northwest southeast southwest'.split(' '))
/** A street's first word written short ("Ft Washington Ave"). */
const SHORT: Record<string, string> = { ft: 'fort', mt: 'mount' }
const STREET_KIND = new Set('st street ave avenue rd road blvd boulevard dr drive ln lane way pl place ct court pike tpke turnpike hwy highway pkwy parkway ter terrace'.split(' '))
/** The street's own word after the number: "3540 West Peterson Avenue" and
 *  "3542 W Peterson Ave" are both peterson; "Fifth" and "5th" are one. Null
 *  when the address doesn't put a street after its number ("Hahaganah 21"). */
export function streetOf(address: string): string | null {
  // A half after the number ("204 1/2 Main St") is part of the number, not
  // the street: the street came out as "1" and the place, at that very
  // number on Google, was left for a person (Dec 22).
  const after = address.replace(/\b(\d+)\s+\d\/\d\b/g, '$1').replace(/\b(?:suite|ste|unit|apt|floor|fl|bldg|building|room|rm|lot)\b\.?\s*#?\s*[a-z]?\d+[a-z]?,?/gi, ' ').match(/\b\d+(?:-\d+)?[a-z]?\s+([^,]+)/i)?.[1] ?? ''
  const ws = after.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  // A direction ahead of the street's name is left out ("W Peterson"); one
  // that is the name stays ("727 East Avenue" is East, not Avenue).
  const word = ws.find((w, i) => !DIRECTION.has(w) || !ws[i + 1] || STREET_KIND.has(ws[i + 1]))
  return word ? (ORDINALS[word] ?? SHORT[word] ?? word) : null
}

/** The same street number and, where both addresses name a street, the
 *  same street. */
export function sameSpot(list: string, google: string): boolean {
  const n = streetNumber(list)
  if (!n || streetNumber(google) !== n) return false
  if (sameStreet(streetOf(list), streetOf(google))) return true
  // A numbered road is one road however it's written: a list's "6689
  // Highway 85" is Google's "6689 GA-85" (Atlanta's list, Dec 23).
  const road = roadNumber(list)
  return !!road && road === roadNumber(google)
}

/** The number of the numbered road an address is on ("Highway 85",
 *  "GA-85", "Rt 9", "US-1"), or null. */
export function roadNumber(address: string): string | null {
  const street = address.split(',')[0]
  return /\b(?:rt|rte|route|hwy|highway|sr|cr|us|[a-z]{2})\b\.?[\s-]*(\d{1,3})\b/i.exec(street.replace(/^\s*\d+[a-z]?\s+/i, ''))?.[1] ?? null
}

/** Two streets' own words that are one street: the same, or one written
 *  as two words ("Cedarbridge Ave" and "Cedar Bridge Ave"). Unknown on
 *  either side doesn't say they differ. */
export function sameStreet(a: string | null, b: string | null): boolean {
  return !a || !b || a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)))
}

/** A few doors off on the same side of the same street: lists and Google
 *  often number one building differently (Brodsky Center 349 and 345). The
 *  number Google has, or null. */
export function doorsOff(list: string, google: string): number | null {
  const a = Number(streetNumber(list)), b = Number(streetNumber(google))
  if (!a || !b || a === b || (a - b) % 2 !== 0 || Math.abs(a - b) > 10) return null
  return streetOf(list) && streetOf(google) && sameStreet(streetOf(list), streetOf(google)) ? b : null
}

/** One digit apart on the same street: a number mistyped on one side.
 *  Keystone-K's page for Roling's Bakery says 7878 Montgomery Ave and the
 *  listing 7848, and the certificate was turned away as another branch's
 *  (Dec 22). Not a few doors off, which is doorsOff; a branch elsewhere on
 *  the street differs by more (Insomnia's 3417 and 3730 Spruce). */
export function oneDigitOff(list: string, google: string): boolean {
  const a = streetNumber(list), b = streetNumber(google)
  if (!a || !b || a === b || a.length !== b.length || a.length < 3) return false
  if ([...a].filter((d, i) => d !== b[i]).length !== 1) return false
  return !!streetOf(list) && !!streetOf(google) && sameStreet(streetOf(list), streetOf(google))
}

// Words that don't say which place it is.
// "Caterers" too: Carltun on the Bay Glatt Kosher Caterers was taken as
// Lederman Caterers, another caterer in the same temple (Dec 22).
const PLAIN = new Set('the a an and of by at on in kosher glatt llc inc co st rd ave blvd catering caterer caterers bakery bakers cafe café restaurant pizza grill market shop store deli donut donuts'.split(' '))
const STREET = /\b(?:rt|rte|route)\.?\s*\d+\b|\b[a-z]+\s+(?:st|street|ave|avenue|rd|road|blvd|tpke|pike|hwy)\b\.?/gi
/** A name's words that say which place it is: what the list puts in
 *  brackets is left out, and so are a web ending (".com") and a street it
 *  names ("NPGS Main St.", "Village Pizza Rt 9"). */
export function nameWords(n: string): string[] {
  return n.replace(/\([^)]*\)/g, ' ').replace(/\.(?:com|net|org)\b/gi, ' ').replace(STREET, ' ').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !PLAIN.has(w))
}
/** One letter added or dropped ("Gotts", "Gots"). Not one changed:
 *  "Bakes" is not "Baked". */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) !== 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1)
}
/** Two words that are one: the same, one cut short ("Yehuda", "Yehudah")
 *  or a letter short ("Gotts", "Gots"). */
const like = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a) || oneOff(a, b)))

function sameOneName(list: string, google: string): boolean {
  const want = nameWords(list)
  const have = nameWords(google)
  // Two or more words of one name, run together, as one word of the other.
  const runs = (ws: string[]) => ws.flatMap((_, i) => ws.slice(i + 1).map((__, k) => ({ from: i, to: i + k + 2, word: ws.slice(i, i + k + 2).join('') })))
  const inRun = (i: number) => runs(want).some((r) => r.from <= i && i < r.to && have.includes(r.word))
  const isRun = (w: string) => runs(have).some((r) => r.word === w)
  return want.length > 0 && want.every((w, i) => have.some((h) => like(w, h)) || inRun(i) || isRun(w))
}
/** The list's name is Google's: every word of the list's name that says
 *  which place it is, is in Google's ("Tessler Catering" is not a place
 *  called "Catering", "Baked by Bracha" is not "Baked"). "X dba Y" is
 *  either name. For a match on the name alone. */
export function sameName(list: string, google: string): boolean {
  return list.split(/\s+d\/?b\/?a\s+/i).some((n) => sameOneName(n, google))
}

/** The two names share a word that says which place it is. Enough at an
 *  address that already agrees ("Rita's Water Ice - Roosevelt Mall" is
 *  "Rita's Italian Ice & Frozen Custard" at the mall's number); never
 *  enough alone. */
export function sharesName(list: string, google: string): boolean {
  const have = nameWords(google)
  if (nameWords(list).some((w) => w.length >= 3 && have.some((h) => like(w, h)))) return true
  // A name whose own word is two letters has no word to share, and is
  // still Google's when Google's begins with all of it: "EB Catering Co"
  // and "EB Catering Co. | Kosher Catering | Atlanta GA" (Dec 23).
  const whole = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return whole(list).length >= 6 && whole(google).startsWith(whole(list))
}

/** Google's kinds for somewhere a visitor buys food, each a whole kind:
 *  "barber_shop" has "bar" in it and "book_store" has "store". */
const FOOD_KINDS = new Set(['restaurant', 'bakery', 'cafe', 'meal_takeaway', 'meal_delivery', 'food', 'grocery_or_supermarket', 'supermarket', 'convenience_store', 'liquor_store', 'bar'])
export const sellsFood = (types: readonly string[]) => types.some((t) => FOOD_KINDS.has(t))

/** Kinds of place that hold other places: a counter, a bakery or a stand
 *  inside one is not the store itself. */
const HOLDS_OTHERS = new Set(['supermarket', 'grocery_or_supermarket', 'department_store', 'shopping_mall'])

/** The list means something inside Google's place, not the place: it
 *  calls it a bakery or a restaurant where Google has a supermarket, or
 *  names more than the store ("Whole Foods - Fresh Fish Counter"). Words
 *  that are only its address ("GIANT - Huntingdon Pike") don't count. */
export function partOf(line: ListLine, g: GooglePlace): boolean {
  if (!g.types.some((t) => HOLDS_OTHERS.has(t))) return false
  // The store itself, under its own name, is no part of it: "Kosher
  // Gourmet", listed as a caterer, is Google's "The Kosher Gourmet", and
  // "TipTop Kosher Market Atlanta", listed as a restaurant, is "Tip Top
  // Kosher Market Atlanta" (Atlanta's list, Dec 23: both waited).
  // Only the very name, a leading "The" and its spacing aside: "GIANT -
  // Huntingdon Pike", listed as a bakery, is still the bakery in a GIANT.
  const very = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/^the/, '')
  if (very(line.name) === very(g.name)) return false
  if (line.storeType?.trim()) return true
  const have = nameWords(g.name)
  const where = new Set(`${line.address} ${g.address}`.toLowerCase().split(/[^a-z0-9]+/))
  return nameWords(line.name).some((w) => !have.some((h) => like(w, h)) && !where.has(w))
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const wait = (why: string, offered: GooglePlace[]): Choice => ({ place: null, how: `waits for a person: ${why}`, offered })

// ── Which of a list's places the food page shows (decided Dec 23) ──────────
// A kosher agency lists what it supervises, and that is more than where a
// visitor can get food: a bottling plant, a school's kitchen, a
// university's dining hall. The user, asked whether to show those: counters
// and caterers yes, wholesale and institutions no ("Yes, that way"), and a
// university's dining hall left off too for now. The test is whether a visitor can
// get food from it. This says which kind a line is, from the list's own
// words; what a listing of each kind looks like isn't decided here.

/** What kind of place a list's line is, by what the list calls it. */
export type ListKind = 'shop' | 'counter' | 'caterer' | 'dining' | 'wholesale' | 'institution'

const WHOLESALE = /\bwholesale\b|\bsymbol only\b|\bbottling\b|\bmanufactur|\bdistribut(?:or|ion|ing)\b|\bindustrial\b|\bco-?pack/i
const DINING = /\buniversity\b|\bcollege\b|\bhillel\b|\bcampus\b/i
/** A school by its name's last word or its kitchen, never a deli that is
 *  only called "Old School". */
const INSTITUTION = /\b(?:school|academy|yeshiva)\s*$|\bschool['’]?s? (?:kitchen|cafeteria|lunch)\b|\bday ?care\b|\bnursing\b|\brehab|\bassisted living\b|\bsenior (?:living|center|centre)\b|\bhospital\b|\b(?:enrichment|community|children['’]?s|care|adult day) cent(?:er|re)\b|\bfood program\b|\bsummer camp\b/i
const CATERER = /\bcater(?:er|ers|ing)\b|\bevents?\b/i
const COUNTER = /\bcounter\b|\bkiosk\b/i

/** The kind of place a line is. The list's own heading for it ("Catering")
 *  and its name ("Betty Inc. (Wholesale – with symbol only)") say; a line
 *  that says nothing of the kind is a shop. Wholesale first: a plant that
 *  also caters is still not somewhere to buy food. */
export function listKind(line: Pick<ListLine, 'name' | 'storeType'>): ListKind {
  const said = `${line.name} ${line.storeType ?? ''}`
  if (WHOLESALE.test(said)) return 'wholesale'
  if (DINING.test(said)) return 'dining'
  if (INSTITUTION.test(said)) return 'institution'
  if (CATERER.test(said)) return 'caterer'
  if (COUNTER.test(said)) return 'counter'
  return 'shop'
}

/** A kind the food page leaves off, and why, for the line a person reads;
 *  null for a kind it shows. Left off isn't lost: an admin can still add
 *  the place by hand. */
export function leftOff(kind: ListKind): string | null {
  if (kind === 'wholesale') return 'left off: wholesale or a manufacturer, not somewhere a visitor buys food'
  if (kind === 'institution') return 'left off: an institution, not open to the public'
  // Left off for now, to add later if wanted (the user, Dec 23: "i say we
  // leave dining halls off for now"): whether one admits the public isn't
  // on the list, and a visitor turned away is worse than no listing.
  if (kind === 'dining') return 'left off: a university’s or Hillel’s dining hall'
  return null
}

/** Whether Google's place is the kind of place the list means: null when
 *  it is, or why it isn't, for the line a person reads. */
export type Accept = (line: ListLine, g: GooglePlace) => string | null

/** A food place: somewhere a visitor buys food, and the place itself, not
 *  the store it is a counter in. */
export const foodPlace: Accept = (line, g) => {
  if (!sellsFood(g.types)) return `Google calls it ${g.types.filter((t) => !/^(point_of_interest|establishment)$/.test(t)).slice(0, 2).join(', ') || 'a business'}, not somewhere to buy food`
  if (partOf(line, g)) return `it looks like part of ${g.name}, not the whole store`
  return null
}

/** What every taken place must pass, however it was found. */
function checked(line: ListLine, g: GooglePlace, how: string, accept: Accept): Choice {
  if (g.status === 'CLOSED_PERMANENTLY') return wait('Google says it has closed for good', [g])
  const no = accept(line, g)
  return no ? wait(no, [g]) : { place: g, how, offered: [] }
}

/** The place the list's own Google Maps link opens, taken when its name,
 *  area and street number agree with the list's; else why not. */
export function chooseLinked(line: ListLine, linked: GooglePlace, inArea: (address: string) => boolean, accept: Accept = foodPlace): Choice | { refused: string } {
  const want = streetNumber(line.address)
  const off = want && streetNumber(linked.address) !== want ? doorsOff(line.address, linked.address) : null
  const numberOk = !want || sameSpot(line.address, linked.address) || off !== null
  const named = sharesName(line.name, linked.name) || sameName(line.name, linked.name)
  if (!named) return { refused: 'another name' }
  if (!inArea(linked.address)) return { refused: 'another area' }
  if (!numberOk) return { refused: 'another street number' }
  return checked(line, linked, `its own Google Maps link${off !== null ? ` (${off}, the list says ${want})` : ''}`, accept)
}

/** A phone number's ten digits, however it's written; null for less. */
export function phoneDigits(phone: string | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? d : null
}

/** How far apart a place's name may be written and still be one entry:
 *  a list's page says a name as a title, again as a heading, again over
 *  its address (Keystone-K's says it four times in five lines). */
const ONE_ENTRY_LINES = 8

/** The first phone a list prints with a place: from the line that names
 *  it to three lines under the last line that does. A name written again
 *  further down the page is another branch or a heading, and whose phone
 *  it is isn't code's to say. Read by code from the list's own text, so
 *  the number is the list's. */
export function phoneBeside(listText: string, name: string): string | null {
  const plainName = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const want = plainName(name)
  if (want.length < 4) return null
  const lines = listText.split('\n')
  const at = lines.flatMap((l, i) => (plainName(l).includes(want) ? [i] : []))
  if (!at.length || at.at(-1)! - at[0] > ONE_ENTRY_LINES) return null
  const PHONE = /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/
  // A phone or a street address between two of its names is the first
  // of two entries, a chain's branches one after the other: not one
  // entry said twice.
  if (lines.slice(at[0], at.at(-1)!).some((l) => PHONE.test(l) || /^\s*\d+\s+[A-Za-z]/.test(l))) return null
  for (const l of lines.slice(at[0], at.at(-1)! + 4)) {
    const m = PHONE.exec(l)
    if (m) return m[0]
  }
  return null
}

/** The one place of Google's with the list's phone, when it is plainly
 *  the same place besides: its name shares a word with the list's, or it
 *  is at the list's street number. A phone alone isn't taken: a caterer
 *  and the hall it works from can share one. Null when the list gives no
 *  phone, none of Google's has it, or more than one does (a chain's
 *  central line). */
function byPhone(line: ListLine, all: readonly GooglePlace[], inArea: (address: string) => boolean): GooglePlace | null {
  const want = phoneDigits(line.phone)
  if (!want) return null
  const same = all.filter((c) => phoneDigits(c.phone) === want)
  if (same.length !== 1) return null
  const [g] = same
  if (!inArea(g.address)) return null
  return sharesName(line.name, g.name) || (!!streetNumber(line.address) && sameSpot(line.address, g.address)) ? g : null
}

/** Among Google's places for a list's line, the one it means, or why it
 *  waits for a person. Before it waits, the list's phone is tried
 *  (byPhone): the same number at a place that is otherwise plainly this
 *  one settles a street number typed wrong, two of one name, a name
 *  written two ways.
 *  - With a street number: the place at that number, on that street, in
 *    the list's area, whose name shares a word with the list's; else the
 *    same name a few doors off; else it waits, saying what is there.
 *  - Else with a website: the one place of that name whose website it is.
 *    Several of that name with it are a chain's branches: it waits.
 *  - Else by name: the one place of that name in the list's town or
 *    state, and only when the list says where that is. */
export function choosePlace(
  line: ListLine,
  found: readonly GooglePlace[],
  {
    inArea,
    areaKnown,
    areaLabel,
    websites,
    numberFrom = '',
    accept = foodPlace,
  }: {
    inArea: (address: string) => boolean
    /** The list says which town or state the place is in. */
    areaKnown: boolean
    /** "its town", "PA": for the line that says why. */
    areaLabel: string
    /** Google's website for each place, by place id, when the list links one. */
    websites?: ReadonlyMap<string, string>
    /** " its certificate gave": where the street number came from, if not the list. */
    numberFrom?: string
    /** The kind of place the list is of; a food place unless said. */
    accept?: Accept
  },
): Choice {
  const all = [...found]
  // The kinds the food page doesn't show are left off before Google's
  // places are weighed.
  const off = accept === foodPlace ? leftOff(listKind(line)) : null
  if (off) return { place: null, how: off, offered: [] }
  if (!all.length) return { place: null, how: 'Google couldn’t find it', offered: [] }
  // What waiting falls back on: the place with the list's phone, if it
  // passes what every taken place must.
  const phoned = byPhone(line, all, inArea)
  const orWait = (why: string, offered: GooglePlace[]): Choice => (phoned ? checked(line, phoned, `same phone number (else it would wait: ${why})`, accept) : wait(why, offered))
  const want = streetNumber(line.address)
  if (want) {
    const at = all.filter((c) => sameSpot(line.address, c.address) && inArea(c.address))
    const named = at.filter((c) => sharesName(line.name, c.name))
    const g = named.find((c) => sameName(line.name, c.name)) ?? named[0]
    if (g) return checked(line, g, `at the street number${numberFrom}`, accept)
    const near = all.filter((c) => doorsOff(line.address, c.address) !== null && inArea(c.address) && sameName(line.name, c.name))
    if (near.length === 1) return checked(line, near[0], `a few doors off (${streetNumber(near[0].address)}, the list says ${want})`, accept)
    if (at.length) return orWait(`at ${want} Google has ${at[0].name}, another name`, at)
    return orWait(`none of Google’s ${all.length} at ${want}`, all)
  }
  if (line.website) {
    const named = all.filter((c) => sharesName(line.name, c.name))
    const theirs = named.filter((c) => host(websites?.get(c.placeId) ?? '') === host(line.website!))
    if (theirs.length === 1) return checked(line, theirs[0], 'same website', accept)
    if (theirs.length > 1) return orWait(`${theirs.length} branches share the website the list links`, theirs)
    return orWait('none of Google’s has the website the list links', all)
  }
  if (!areaKnown) return orWait('the list gives no address, and no town or state to look in', all)
  const here = all.filter((c) => sameName(line.name, c.name) && inArea(c.address))
  if (here.length === 1) return checked(line, here[0], `by name, the only one in ${areaLabel}`, accept)
  return orWait(here.length ? `${here.length} by that name` : `none by that name in ${areaLabel}`, here.length ? here : all)
}
