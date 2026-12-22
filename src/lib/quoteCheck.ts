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

/** The answer as one of the field's choices, as the field writes it, or
 *  null when it isn't one. */
export function oneOf(answer: string | null | undefined, choices: readonly string[]): string | null {
  const a = (answer ?? '').trim().toLowerCase()
  return a ? (choices.find((c) => c.trim().toLowerCase() === a) ?? null) : null
}
