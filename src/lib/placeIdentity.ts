import { baseName } from './keystoneWatch'
import { ownWords } from './listHandRules'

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
//   4. The same name, and no two different street numbers.
//   5. The same street number, and one name's words all in the other's.
//   6. The same website, names that could be one place's, and no two
//      different street numbers.
// Pure. The readers written for one list each (keystoneWatch.ts,
// mekorWatch.ts, kclWatch.ts) and Refuah's match still ask their own way
// until they are moved; nothing new should.

/** A name with its branch, spaces and filler gone (kclWatch's compact). */
export const compact = (name: string) => baseName(name.split(/\s+\|\s+/)[0]).replace(/ /g, '')

/** Shorter than this and a name starting another tells nothing. */
const MIN_PREFIX = 6

const streetNumber = (address: string | null | undefined) => address?.match(/^\s*(\d+)/)?.[1] ?? null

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
const namesNear = (a: string, b: string) => ownWords(a).some((w) => ownWords(b).includes(w)) || (compact(a).length >= 4 && compact(a).slice(0, 4) === compact(b).slice(0, 4))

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
  if (pa && pb && pa === pb && namesNear(a.name, b.name)) return true
  const [na, nb] = [streetNumber(a.address), streetNumber(b.address)]
  if (sameName(a.name, b.name)) return !na || !nb || na === nb
  if (na && na === nb && nameWithin(a.name, b.name)) return true
  // Its own website, and names that could be one place's, with no two
  // different street numbers: a chain's branches share a site and are
  // told apart by where they are.
  return hostOf(a.website) !== null && hostOf(a.website) === hostOf(b.website) && (!na || !nb || na === nb) && namesNear(a.name, b.name)
}

const hostOf = (u: string | null | undefined) => {
  if (!u?.trim()) return null
  try {
    return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/** One name's words all in the other's: "Mama's Falafel" in "Mama's
 *  Vegetarian Falafel". Kinds count here: at one street number, a deli
 *  and a pizza shop of one name are two places. */
function nameWithin(a: string, b: string): boolean {
  const [x, y] = [a, b].map((n) => baseName(n).split(' ').filter((w) => w.length >= 3))
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length > 0 && short.every((w) => long.includes(w))
}

/** Whether a place the list names is one the guide knows: asked before
 *  Google is, so a list of eighty places the guide has costs no eighty
 *  paid calls a night. */
export function knownPlaceAmong(place: PlaceKeys, known: readonly PlaceKeys[]): boolean {
  return known.some((k) => samePlace(place, k))
}
