// A place's address from its own website. Some kosher agencies list
// names and nothing else: Lighthouse Kosher's page is a list of names,
// each linked to the place's own site. A person would click through and
// read the address off the place's contact page or the foot of its home
// page; until Dec 23 the watch didn't, and such a place waited for a
// person with "the list gives no address" (34 of the 60 still waiting on
// the tuned lists). The user: "what would a human do if they were looking
// online?", then "Yes, build it".
//
// Code alone, no AI: an address is either in the page's own structured
// data (a restaurant's site usually says its PostalAddress for Google) or
// written in its words as a street number, a street and a town with its
// state. The site is the place's own, so what it says is a primary
// source. It only stands in for an address the list didn't give: the
// place is still matched to Google's by every rule in placeMatch.ts.

import { sameSpot, streetNumber } from './placeMatch'

const STREET_KIND =
  '(?:st|street|ave|avenue|av|rd|road|blvd|boulevard|dr|drive|ln|lane|way|hwy|highway|pike|plaza|plz|pkwy|parkway|ct|court|pl|place|sq|square|tpke|turnpike|ter|terrace|cir|circle|broadway|row|walk|mall|alley)'
const STATE = '(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])'
/** "1441 W Norris St, Philadelphia, PA 19122", "204 1/2 Main Street Suite 3 Springfield, IL". */
const WRITTEN = new RegExp(
  `\\b(\\d{1,6}(?:-\\d{1,4})?(?:\\s+1/2)?\\s+(?:[NSEW]\\.?\\s+)?(?:[A-Za-z0-9.'’]+\\s+){0,4}?${STREET_KIND}\\b\\.?(?:\\s+(?:[NSEW]|NE|NW|SE|SW)\\b)?(?:[,\\s]+(?:suite|ste|unit|#)\\s*[\\w-]+)?)[,\\s]+([A-Za-z][A-Za-z .'’]{1,28}?)[,\\s]+(${STATE})\\b(?:[,\\s]+(\\d{5})(?:-\\d{4})?)?`,
  'gi',
)

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim()

/** Addresses a page's structured data gives (schema.org PostalAddress),
 *  as "street, town, ST zip". */
export function addressesInData(html: string): string[] {
  const out: string[] = []
  const walk = (v: unknown): void => {
    if (!v || typeof v !== 'object') return
    if (Array.isArray(v)) return v.forEach(walk)
    const o = v as Record<string, unknown>
    if (typeof o.streetAddress === 'string' && o.streetAddress.trim()) {
      const rest = [o.addressLocality, [o.addressRegion, o.postalCode].filter((x) => typeof x === 'string' && x).join(' ')].filter((x) => typeof x === 'string' && x)
      out.push(tidy([o.streetAddress, ...rest].join(', ')))
    }
    Object.values(o).forEach(walk)
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]))
    } catch {
      // Not JSON: nothing to read from it.
    }
  }
  return out
}

/** Addresses written in a page's words: a street number, a street, a town
 *  and its state, on one line or two. */
export function addressesInWords(text: string): string[] {
  // A site writes its street on one line and its town on the next.
  const joined = text.replace(/\n+/g, ', ')
  return [...joined.matchAll(WRITTEN)].map((m) => tidy(`${m[1]}, ${m[2]}, ${m[3]}${m[4] ? ` ${m[4]}` : ''}`))
}

export type OwnAddress = { address: string } | { several: string[] } | null

/** The one address a place's own pages give, in the list's area; the
 *  several they give when it has branches (which one the list means isn't
 *  code's to say); null when they give none there. An address elsewhere
 *  is a head office or a supplier, and is left out. */
export function ownAddress(pages: readonly { html: string; text: string }[], inArea: (address: string) => boolean): OwnAddress {
  const all = pages.flatMap((p) => [...addressesInData(p.html), ...addressesInWords(p.text)]).filter((a) => streetNumber(a) && inArea(a))
  const distinct: string[] = []
  // Structured data first, so its fuller form is the one kept.
  for (const a of all) if (!distinct.some((d) => sameSpot(d, a))) distinct.push(a)
  if (!distinct.length) return null
  return distinct.length === 1 ? { address: distinct[0] } : { several: distinct }
}

/** The links on a place's home page that lead to where it is. */
export const WHERE_LINK = /\bcontact\b|\blocations?\b|\bvisit\b|\bfind us\b|\bdirections\b|\bhours\b|\babout\b/i
