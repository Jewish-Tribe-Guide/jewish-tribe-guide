// ── What a kosher certificate says of a place (Dec 22) ──────────────────────
// The AI reads a certificate, a letter or an agency's page for one food
// place; this decides what of its answer stands. It began in the trial
// (scripts/trial/foodCerts.mts), where a review found:
// - Meat/Dairy kept from a certificate the AI itself said was another
//   place's (Insomnia's, for a branch at another address);
// - "Cholov Yisroel: yes" for "available upon request";
// - "Deli – Glatt Kosher / Bakery – Pareve" read as Parve alone;
// - no check that the quoted words are on the certificate, and none of its
//   date: 12 of Philly's linked certificates had run out.

import { doorsOff, oneDigitOff, sameSpot, streetNumber } from './placeMatch'
import { quoteOn, type QuoteCheck } from './quoteCheck'

export const FOOD_TYPES = ['Meat', 'Dairy', 'Parve'] as const
export type FoodType = (typeof FOOD_TYPES)[number]

export const CERTIFICATE_PROMPT = `You are reading what may be a kosher certificate, a letter of certification, or a kosher agency's page for one food place. Say only what these pages say, never what you know.

Answer as JSON:
{"for_this_place": true|false (it certifies the place you're asked about, by its name or an obvious form of it; go by the name, and give the addresses as written: they are compared afterwards),
 "agency": "the certifying agency as written, or empty",
 "locations": ["each certified street address as written"],
 "food_types": [{"type": "Meat"|"Dairy"|"Parve", "quote": "the exact words that say it"}] one for each the page says this place is certified as. Glatt, fleishig, beef or a meat deli is Meat; milchig, chalav or cholov is Dairy; pareve or parve is Parve. A place with two parts has both ("Deli – Glatt Kosher / Bakery – Pareve" is Meat and Parve). [] if it doesn't say,
 "cholov_yisroel": "yes" only if the page says its dairy is Cholov Yisroel | "on request" if it says Cholov Yisroel is available on or by request, or only for some items | "no" if it says Cholov Stam | "" if it doesn't say,
 "cholov_yisroel_quote": "the exact words, or empty",
 "expires": "the date it's valid until as written, or empty",
 "note": "anything the page limits (only some items, only some locations), or empty"}`

export type CertificateRead = {
  /** It certifies this place: the AI says so, and no address on it says otherwise. */
  forThisPlace: boolean
  /** Why not, when it isn't: for the line a person reads. */
  notThisPlaceWhy: string | null
  agency: string
  locations: string[]
  /** Only what the certificate's own words say, and only for this place. */
  foodTypes: { type: FoodType; quote: string; quoteCheck: QuoteCheck }[]
  cholovYisroel: 'yes' | 'on request' | 'no' | null
  cholovYisroelQuote: string | null
  expiresAsWritten: string | null
  /** The day it runs out, when the date as written could be read. */
  expires: string | null
  expired: boolean
  note: string | null
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
/** The last day a certificate is good for, from its date as written:
 *  "12/31/2024", "DECEMBER 31, 2025", "December 31st, 2026", "May 2027"
 *  (the month's last day). Null when it isn't a date we can read. */
export function expiryDate(written: string): string | null {
  const s = written.trim().toLowerCase()
  const slash = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/)
  if (slash) return iso(Number(slash[3]), Number(slash[1]), Number(slash[2]))
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m.slice(0, 3)}[a-z]*\\b`).test(s))
  const year = s.match(/\b(20\d{2})\b/)?.[1]
  if (month < 0 || !year) return null
  const day = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*\/)/)?.[1]
  const last = new Date(Date.UTC(Number(year), month + 1, 0)).getUTCDate()
  return iso(Number(year), month + 1, day && Number(day) <= last ? Number(day) : last)
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** The AI's reading of a certificate, kept only where it stands.
 *  `texts`: the words it was shown; `pictures`: it was also shown a picture
 *  or a PDF with no words in it, whose quotes can't be checked.
 *  `ourAddress`: the listing's, to hold a certificate for another branch. */
export function tidyCertificate(raw: unknown, { texts, pictures, ourAddress, today }: { texts: readonly string[]; pictures: boolean; ourAddress: string; today: string }): CertificateRead {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const locations = (Array.isArray(r.locations) ? r.locations : []).map(text).filter(Boolean)
  // An address on it that isn't ours: the same number on the same street,
  // or a few doors off (Slices and Rolls: 370 and 368), is ours.
  const numbered = locations.filter((l) => streetNumber(l))
  // Or, when it gives the one address, a number one digit from ours on
  // our street: mistyped on one side (Roling's, 7878 and 7848).
  const here =
    !streetNumber(ourAddress) || !numbered.length || numbered.some((l) => sameSpot(ourAddress, l) || doorsOff(ourAddress, l) !== null) || (numbered.length === 1 && oneDigitOff(ourAddress, numbered[0]))
  const says = r.for_this_place === true
  const forThisPlace = says && here
  const notThisPlaceWhy = forThisPlace ? null : !says ? 'it is for another place' : `it gives another address (${numbered.join('; ')})`
  const given = Array.isArray(r.food_types) ? (r.food_types as Record<string, unknown>[]) : []
  const foodTypes: CertificateRead['foodTypes'] = []
  if (forThisPlace) {
    for (const type of FOOD_TYPES) {
      const g = given.find((x) => x && text(x.type).toLowerCase() === type.toLowerCase())
      if (!g) continue
      const quoteCheck = quoteOn(text(g.quote), texts, { pictures })
      if (quoteCheck !== 'not') foodTypes.push({ type, quote: text(g.quote), quoteCheck })
    }
  }
  const cy = text(r.cholov_yisroel).toLowerCase()
  const cyQuote = text(r.cholov_yisroel_quote)
  const cyStands = forThisPlace && (cy === 'yes' || cy === 'on request' || cy === 'no') && quoteOn(cyQuote, texts, { pictures }) !== 'not'
  // "Yes" never stands on words that say on request.
  const cholovYisroel = !cyStands ? null : cy === 'yes' && /\b(?:request|available|ask|inquire)\b/i.test(cyQuote) ? 'on request' : (cy as 'yes' | 'on request' | 'no')
  const expiresAsWritten = text(r.expires) || null
  const expires = expiresAsWritten ? expiryDate(expiresAsWritten) : null
  return {
    forThisPlace,
    notThisPlaceWhy,
    agency: text(r.agency),
    locations,
    foodTypes,
    cholovYisroel,
    cholovYisroelQuote: cyStands ? cyQuote : null,
    expiresAsWritten,
    expires,
    expired: !!expires && expires < today,
    note: text(r.note) || null,
  }
}
