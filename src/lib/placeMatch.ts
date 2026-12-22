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
}

export type GooglePlace = { placeId: string; name: string; address: string; status: string; types: string[] }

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

const DIRECTION = new Set('n s e w ne nw se sw north south east west'.split(' '))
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
  return sameStreet(streetOf(list), streetOf(google))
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
  return nameWords(list).some((w) => w.length >= 3 && have.some((h) => like(w, h)))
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

/** Among Google's places for a list's line, the one it means, or why it
 *  waits for a person.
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
  if (!all.length) return { place: null, how: 'Google couldn’t find it', offered: [] }
  const want = streetNumber(line.address)
  if (want) {
    const at = all.filter((c) => sameSpot(line.address, c.address) && inArea(c.address))
    const named = at.filter((c) => sharesName(line.name, c.name))
    const g = named.find((c) => sameName(line.name, c.name)) ?? named[0]
    if (g) return checked(line, g, `at the street number${numberFrom}`, accept)
    const near = all.filter((c) => doorsOff(line.address, c.address) !== null && inArea(c.address) && sameName(line.name, c.name))
    if (near.length === 1) return checked(line, near[0], `a few doors off (${streetNumber(near[0].address)}, the list says ${want})`, accept)
    if (at.length) return wait(`at ${want} Google has ${at[0].name}, another name`, at)
    return wait(`none of Google’s ${all.length} at ${want}`, all)
  }
  if (line.website) {
    const named = all.filter((c) => sharesName(line.name, c.name))
    const theirs = named.filter((c) => host(websites?.get(c.placeId) ?? '') === host(line.website!))
    if (theirs.length === 1) return checked(line, theirs[0], 'same website', accept)
    if (theirs.length > 1) return wait(`${theirs.length} branches share the website the list links`, theirs)
    return wait('none of Google’s has the website the list links', all)
  }
  if (!areaKnown) return wait('the list gives no address, and no town or state to look in', all)
  const here = all.filter((c) => sameName(line.name, c.name) && inArea(c.address))
  if (here.length === 1) return checked(line, here[0], `by name, the only one in ${areaLabel}`, accept)
  return wait(here.length ? `${here.length} by that name` : `none by that name in ${areaLabel}`, here.length ? here : all)
}
