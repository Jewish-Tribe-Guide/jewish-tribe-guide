// ── Is what the AI read really on the page? (Dec 22) ────────────────────────
// Every reader asks the AI for the page's own words beside an answer. Until
// Dec 22 only the mikvah sections reader looked for those words on the page;
// the certificate, food-site, shul and address readers took them on trust,
// so an answer from what the AI knows of a place, with a made-up quote, went
// through. These are the checks, for every reader: no words on the page, no
// answer; an answer that isn't one of the field's choices is no answer.

/** Letters and digits only, any alphabet: a quote copied with other quote
 *  marks, spacing or dashes is still the page's. */
const bare = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

/** Where a quote stands against the words a reader was shown:
 *  - 'on': those words are there;
 *  - 'not': they aren't, so the answer goes;
 *  - 'unseen': there were no words to look in (a picture, a scanned PDF),
 *    so the quote can't be checked and a person looks. */
export type QuoteCheck = 'on' | 'not' | 'unseen'

export function quoteOn(quote: string | null | undefined, texts: readonly string[], { min = 3, pictures = false }: { min?: number; pictures?: boolean } = {}): QuoteCheck {
  const q = bare(quote ?? '')
  if (q.length < min) return 'not'
  if (texts.some((t) => bare(t).includes(q))) return 'on'
  return pictures ? 'unseen' : 'not'
}

/** Words that say no: a quote for "not offered" needs one. "A warm and
 *  inviting space for women" was given as the words saying a mikvah has no
 *  men's section (Dec 22). */
const NO = /\b(?:no|not|never|none|only|solely|exclusively|except|closed|don[’']?t|doesn[’']?t|isn[’']?t|aren[’']?t|cannot|can[’']?t|won[’']?t|without|unavailable|discontinued|no longer)\b/i
export const saysNo = (quote: string) => NO.test(quote)

/** A movement's own body, and the movement it is. */
const MOVEMENT_BODIES: [RegExp, string][] = [
  [/\b(?:uscj|united synagogue of conservative judaism|rabbinical assembly)\b/, 'conservative'],
  [/\b(?:urj|union for reform judaism|central conference of american rabbis)\b/, 'reform'],
  [/\b(?:reconstructing judaism|jewish reconstructionist)\b/, 'reconstructionist'],
  [/\b(?:orthodox union|young israel|chabad|lubavitch|agudath israel)\b/, 'orthodox'],
]

/** The answer as one of the field's choices, as the field writes it, or
 *  null when it isn't one. */
export function oneOf(answer: string | null | undefined, choices: readonly string[]): string | null {
  const a = (answer ?? '').trim().toLowerCase()
  if (!a) return null
  const exact = choices.find((c) => c.trim().toLowerCase() === a)
  if (exact) return exact
  // The choice inside a few more words: B'nai Abraham's site says "an
  // Orthodox congregation", the AI gave that back, and it was thrown out
  // for not being the choice word for word (Dec 22). Only when the answer
  // names one choice (the longest, when one holds another: "Modern
  // Orthodox" over "Orthodox"), and never one it says no to.
  const esc = (c: string) => c.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // A movement's own body is that movement: the AI gave "USCJ" for
  // Shaarey Zedek and "Chabad-Lubavitch" for a Chabad house, and each was
  // thrown out as not a choice (Dec 22, the set-aside shuls, second
  // reading). Only where the field has that choice.
  const body = MOVEMENT_BODIES.find(([words]) => words.test(a))?.[1]
  const asBody = body && choices.find((c) => c.trim().toLowerCase() === body)
  if (asBody) return asBody
  const named = choices.filter((c) => c.trim() && new RegExp(`(?<![\\w-])${esc(c)}(?![\\w-])`).test(a) && !new RegExp(`\\b(?:non|not|no longer|formerly|un)[\\s-]+${esc(c)}`).test(a))
  if (!named.length) return null
  const longest = [...named].sort((x, y) => y.length - x.length)[0]
  return named.every((c) => longest.toLowerCase().includes(c.trim().toLowerCase())) ? longest : null
}

/** A drafted description that the place's own name or its kosher list
 *  contradicts, so it doesn't stand: "Vegan Cafe", from Google's summary,
 *  for Melrose Burgers 'N Fries Glatt Kosher Grill, which its list marks
 *  Meat (Dec 22, the set-aside places). Only the plain clashes: a meatless
 *  word against Meat or a meat place's name, a meat word against Dairy or
 *  Parve. The reason, or null. */
const MEATLESS = /\b(?:vegan|vegetarian|plant[- ]based|dairy|cheese|pizza(?:ria)?)\b/i
const MEATY = /\b(?:steak\w*|burgers?|bbq|barbecue|grill|shawarma|deli|smokehouse|glatt|fleishig|meat)\b/i
const SURELY_MEAT = /\b(?:glatt|steak\w*|bbq|barbecue|smokehouse|shawarma|fleishig)\b/i
export function contradicted(short: string, { name = '', foodType = '' }: { name?: string; foodType?: string }): string | null {
  const meat = /\bmeat\b/i.test(foodType) && !/dairy|parve|pareve/i.test(foodType)
  const meatless = /\b(?:dairy|parve|pareve)\b/i.test(foodType) && !/\bmeat\b/i.test(foodType)
  // By its name only on words no meatless place uses: a vegan place can be
  // a "Burger" or a "Grill", not "Glatt" or a steakhouse.
  if (MEATLESS.test(short) && (meat || (SURELY_MEAT.test(name) && !MEATLESS.test(name)))) return meat ? 'its list says Meat' : 'its own name says otherwise'
  if (MEATY.test(short) && !/\bgrill(?:ed)? cheese\b/i.test(short) && meatless && !MEATY.test(name)) return `its list says ${foodType}`
  return null
}

