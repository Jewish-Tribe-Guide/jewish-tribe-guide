// ── Who certifies a food place, as its own site says (Dec 23) ─────────────
// The user, Dec 23: a restaurant given by its website alone, "are we not
// able to take the [place] from the website and find the certification
// and then find that list?" The first half is here, by code: the sentence
// on the place's own pages that says who supervises it, and the agency as
// written. Nothing is worked out: no sentence, no agency. Finding that
// agency's list from its name is the step after.

export type SupervisionSaid = { agency: string; quote: string }

/** The agency's name: capitalised words, initials and their joining
 *  words, up to the sentence's end. */
const NAME = "((?:(?:[A-Z][\\w’'.-]*|of|the|for|and|&|d’|de)\\s+){0,7}[A-Z][\\w’'.-]*)"
const SAYS = [
  // The agency ahead of the word: "kosher under Springfield Kosher
  // supervision" (a Dallas restaurant's site, missed, Dec 23).
  new RegExp(`\\bunder\\s+(?:the\\s+)?${NAME}\\s+(?:kosher\\s+)?(?:supervision|certification|hashgacha|hashgachah)\\b`),
  new RegExp(`\\bunder\\s+the\\s+(?:strict\\s+|kosher\\s+|rabbinic(?:al)?\\s+|full[- ]time\\s+)*(?:supervision|hashgacha|hashgachah|hashgocho|certification|auspices|kashrus|kashrut)\\s+of\\s+(?:the\\s+)?${NAME}`),
  new RegExp(`\\b(?:certified|supervised)\\s+(?:kosher\\s+)?by\\s+(?:the\\s+)?${NAME}`, 'i'),
  new RegExp(`\\b(?:kosher\\s+)?(?:certification|supervision|hashgacha|hechsher)\\s*(?::|is\\s+(?:provided\\s+)?by|by|from)\\s+(?:the\\s+)?${NAME}`, 'i'),
]

/** The first sentence in a page's words that says who certifies the
 *  place, with the agency as it writes it; null when none does. */
export function supervisionSaid(text: string): SupervisionSaid | null {
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const re of SAYS) {
      // The name's own capitals matter even where the lead-in's don't.
      const m = new RegExp(re.source, re.flags).exec(sentence)
      if (!m) continue
      const start = sentence.indexOf(m[1], m.index)
      const name = new RegExp(`^${NAME}`).exec(sentence.slice(start))?.[1]
      const agency = (name ?? '').replace(/[.,;:]+$/, '').trim()
      if (agency && !/^(?:Our|The|A|An|Us|We|Rabbi|Rabbinic|Rabbinical|Strict|Kosher|Orthodox|Glatt|Full|Constant)$/.test(agency)) return { agency, quote: sentence.trim().slice(0, 240) }
    }
  }
  return null
}
