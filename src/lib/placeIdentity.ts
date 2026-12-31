import { ownWords } from './listHandRules'
import { doorsOff, oneDigitOff, sameSpot, streetNumber } from './placeMatch'

// ── Which place is this? The one answer (docs/design.md, step 1) ───────────
// A place is known by what makes it that place: Google's identity for it,
// a source's own page for it, its phone, its name and where it is, its
// website. Everything that has to tell whether two things are one place
// asks here: the Add box, a list, and each reader as it is moved over.
//
// Before Dec 25 each asked in its own way. The Add box went by Google's id
// or the website alone, so a chain's second branch was "already in the
// guide" and a place with neither could be added twice. A list went by
// name alone: on Keystone-K's list, sixteen places the guide had were
// called new and eight called gone, for a spelling, a shorter name or a
// street number a door off (scripts/exam/listsNight.mts). A mikvah given
// by name was matched to another mikvah (the first Five Towns rehearsal).
//
// In order, the first that settles it:
//   1. Google's identity, when both have one: the same, or not.
//   2. A source's own page for the place, held in one of the guide
//      place's fields.
//   3. The same phone, and names that could be one place's.
//   4. The same name, and not two different spots.
//   5. The same spot, and names that begin with the same word of their
//      own.
//   6. The same website, names that could be one place's, and no two
//      different street numbers.
// Pure. Refuah's match still asks its own way until it is moved; nothing
// new should.

// "Vegan" and "vegetarian" as "kosher": a list says how a place cooks where
// Google leaves it off (Providence's list, Dec 31: "Wildflour Vegan Bakery
// & Cafe" is Google's "Wildflour Bakery and Cafe").
const NAME_NOISE = new Set(['the', 'and', 'kosher', 'vegan', 'vegetarian', 'inc', 'llc', 'co', 'company'])

/** A name with branch suffixes ("– Cherry Hill"), punctuation and filler
 *  words gone. */
export function baseName(name: string): string {
  return name
    .split(/\s+[–—-]\s+/)[0]
    .replace(/\(.*?\)/g, ' ')
    .toLowerCase()
    .replace(/[‘’']/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !NAME_NOISE.has(w))
    .join(' ')
}

/** A name with its branch, spaces and filler gone. */
export const compact = (name: string) => baseName(name.split(/\s+\|\s+/)[0]).replace(/ /g, '')

/** Shorter than this and a name starting another tells nothing. */
const MIN_PREFIX = 6


/** Whether two names are one place's: the same, or one starting the other
 *  ("Made-up Grill" and "Made-up Grill & Bar"). */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [compact(a), compact(b)]
  if (!x || !y) return false
  return x === y || (Math.min(x.length, y.length) >= MIN_PREFIX && (x.startsWith(y) || y.startsWith(x)))
}

const phoneKey = (p: string | null | undefined) => {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : null
}

/** Two names that could be one place's under another spelling: a word of
 *  its own in both, or the same first letters. Not enough alone. */
const namesNear = (a: string, b: string) => ownWords(a).some((w) => ownWords(b).some((v) => wordNear(w, v))) || (compact(a).length >= 4 && compact(a).slice(0, 4) === compact(b).slice(0, 4))

/** One word under two spellings: the same, one beginning the other, or a
 *  letter apart ("rollings" and "rolings"). Short words must be the same. */
function wordNear(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5) return false
  if (a.startsWith(b) || b.startsWith(a)) return true
  if (Math.abs(a.length - b.length) > 1) return false
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  let i = 0
  while (i < short.length && short[i] === long[i]) i++
  return short.slice(i) === long.slice(i + 1) || (short.length === long.length && short.slice(i + 1) === long.slice(i + 1))
}

/** Two names that begin with the same word of their own: "Rita's South
 *  Street West" and "Rita's Italian Ice". At one spot that is one place;
 *  a counter inside a shop ("Simply Sushi – Gourmet Glatt", in Gourmet
 *  Glatt) begins with its own. */
function sameStart(a: string, b: string): boolean {
  const [x, y] = [ownWords(a)[0], ownWords(b)[0]]
  if (x && y) return wordNear(x, y)
  return compact(a).length >= 4 && compact(a).slice(0, 4) === compact(b).slice(0, 4)
}

/** A place as a list or the guide gives it, for telling two as one.
 *  `link`: the list's own page for it; `details`: a guide place's fields,
 *  one of which may hold that page's address. */
export type PlaceKeys = { name: string; address?: string | null; phone?: string | null; website?: string | null; placeId?: string | null; link?: string | null; details?: Record<string, unknown> | null }

/** An address as compared: no http or www, no query, no closing slash. */
export const linkKey = (url: string) => url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')

export const wholeName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Whether a guide place keeps this list page's address in any of its
 *  fields: the surest sign it is that place, whatever either is called
 *  (Keystone-K's own reader matched by it first, keystoneWatch.ts). No
 *  field is named: any that holds the address counts. */
function holdsLink(details: Record<string, unknown> | null | undefined, link: string | null | undefined): boolean {
  if (!link || !details) return false
  const want = linkKey(link)
  return Object.values(details).some((v) => typeof v === 'string' && /^https?:\/\//i.test(v.trim()) && linkKey(v) === want)
}

/** Whether a place a list names is this one. Measured on Keystone-K's
 *  list against its own reader (Dec 25, scripts/exam/listsNight.mts): by
 *  name alone, 16 places the guide has were called new and 8 called gone,
 *  for a spelling ("Judah Mediterranian Grille"), a shorter name ("Mama's
 *  Falafel"), or a street number one door off ("7878" for "7848"). Its
 *  phone settles nearly all of them. So, in order:
 *  - the list's own page for the place, held in one of the guide place's
 *    fields: that place, whatever either is called;
 *  - the same phone, and names that could be one place's;
 *  - the same name, and no two different street numbers (two branches of
 *    a chain are two places);
 *  - the same street number, and one name's words all in the other's. */
export function samePlace(a: PlaceKeys, b: PlaceKeys): boolean {
  // Google's own identity for it: the same one is the same place, and two
  // different ones are two places (two branches of a chain), whatever
  // else agrees.
  if (a.placeId && b.placeId) return a.placeId === b.placeId
  // The list's own page for it, kept in the guide's place: that place.
  if (holdsLink(b.details, a.link) || holdsLink(a.details, b.link)) return true
  const [pa, pb] = [phoneKey(a.phone), phoneKey(b.phone)]
  const here = sameWhere(a.address, b.address)
  // The same phone, and names that could be one place's under another
  // spelling ("Rollings Bakery" and "Roling's Bakery").
  if (pa && pb && pa === pb && namesNear(a.name, b.name)) return true
  // Two different street numbers on it say two branches, unless they are
  // one building numbered two ways (a few doors off, or a digit mistyped).
  const apart = !!streetNumber(a.address ?? '') && !!streetNumber(b.address ?? '') && !here
  if (sameName(a.name, b.name)) return !apart
  if (here && sameStart(a.name, b.name)) return true
  // Its own website, and names that could be one place's, with no two
  // different street numbers: a chain's branches share a site and are
  // told apart by where they are.
  return hostOf(a.website) !== null && hostOf(a.website) === hostOf(b.website) && !apart && namesNear(a.name, b.name)
}

/** The same spot: the same number on the same street, or one building
 *  numbered two ways, a few doors off on the same side or with one digit
 *  mistyped (placeMatch.ts, where a list is matched to Google). */
function sameWhere(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && (sameSpot(a, b) || doorsOff(a, b) !== null || doorsOff(b, a) !== null || oneDigitOff(a, b))
}

/** A web address's site, without its "www". */
export const hostOf = (u: string | null | undefined) => {
  if (!u?.trim()) return null
  try {
    return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/** Whether a place the list names is one the guide knows: asked before
 *  Google is, so a list of eighty places the guide has costs no eighty
 *  paid calls a night. */
export function knownPlaceAmong(place: PlaceKeys, known: readonly PlaceKeys[]): boolean {
  return known.some((k) => samePlace(place, k))
}
