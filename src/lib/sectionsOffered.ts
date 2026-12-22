// ── Which sections a place offers, read from its own pages (Dec 22) ────────
// A mikvah's listing is split into sections (Women's, Men's, Keilim), each
// a yes/no with hours, notes and a phone under it. The hours watch reads a
// section's hours and notes, but the yes/no itself was only ever ticked by
// a person, so a mikvah that opens a keilim mikvah, or a new mikvah with
// nothing ticked, was never noticed (the user, Dec 22: "yes").
//
// The sections are the category's own (hoursSections: a yes/no that hours
// fields hang off by audienceKey), never a mikvah's names in code. One
// reading per place, over all the pages the finder found, since a section
// is often on a page of its own (Lower Merion's men's mikvah). Every answer
// carries the page's words, and code keeps it only when those words are on
// a page: no quote, no answer.

import { saysNo } from './quoteCheck'
import { DEFAULT_READER_MODEL } from './readQuestion'

/** A little thought: with none, the same pages gave Seattle's men's mikveh
 *  "doesn't say" one run and "offered" the next (Dec 22). */
const EFFORT = 'low'

export type SectionAnswer = {
  /** The yes/no field's key ("keilim"). */
  section: string
  label: string
  /** True: the pages say it's offered. False: they say it isn't. Null:
   *  they don't say. */
  offered: boolean | null
  /** The page's own words, found on one of the pages. */
  quote: string | null
  url: string | null
}

export type SectionPage = { url: string; text: string }

/** A section the pages put at another address: a place of its own to
 *  list, not this one's (the user, Dec 22: "it's not about what the shul
 *  names, it's about where it is"). */
export type ElsewhereSection = {
  section: string
  label: string
  /** The other place, in the page's words ("Community Mikvah"). */
  place: string
  /** Its address in the page's words, or null when the page gives none. */
  address: string | null
  quote: string
  url: string
}

export type SectionsRead = { sections: SectionAnswer[]; elsewhere: ElsewhereSection[] }

const PROMPT = `You read a place's own web pages and say which sections of it they show it offers.
For each section asked about, answer from these pages only, never from what places like it usually have:
- "yes": the pages show the place offers it: hours for it, how to book it, a room or entrance for it, how to use it, or a page about it (a page headed "Men's Mikveh" that tells men how to use it is "yes").
- "no": the pages plainly say it isn't offered ("women only", "we do not allow toiveling", "exclusively a women's mikvah", "closed permanently").
- "" when the pages don't say. A section not mentioned is "".
Give "quote": the shortest exact words from the page that show it, copied character for character, and "url": the page they're on. No quote, answer "".
The place's own name can name its section ("Men's Mikveh"); its pages then show that section is offered.
A place is where it is, not what its organisation calls it. A section at this place's address (or in its building) is this place's. A section the pages put at another address or another building, even one run by the same shul, is another place's: answer "" for it here and list it under "elsewhere" with that place's name and address as the page gives them ("" when the page gives no address), the quote and the url.
Answer JSON: {"sections": [{"section": "<key>", "answer": "yes" | "no" | "", "quote": "", "url": ""}], "elsewhere": [{"section": "<key>", "place": "", "address": "", "quote": "", "url": ""}]}`

const squash = (s: string) => s.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

/** The model's answers, kept only where the quote is on the page it names
 *  (or on any page, when it named none or the wrong one). */
export function tidySections(raw: unknown, sections: readonly { section: string; label: string }[], pages: readonly SectionPage[]): SectionAnswer[] {
  const given = raw && typeof raw === 'object' && Array.isArray((raw as { sections?: unknown }).sections) ? ((raw as { sections: unknown[] }).sections as Record<string, unknown>[]) : []
  return sections.map((s) => {
    const r = given.find((g) => g && g.section === s.section)
    const answer = typeof r?.answer === 'string' ? r.answer.trim().toLowerCase() : ''
    const quote = typeof r?.quote === 'string' ? r.quote.trim() : ''
    const none = { section: s.section, label: s.label, offered: null, quote: null, url: null }
    if ((answer !== 'yes' && answer !== 'no') || quote.length < 3) return none
    // "Not offered" needs words that say no (quoteCheck.ts): Ohel Leah's
    // men's section was "not offered" on "A warm and inviting space for
    // women in Cherry Hill" (Dec 22). A wrong no would hide a section.
    if (answer === 'no' && !saysNo(quote)) return none
    const q = squash(quote)
    const named = pages.find((p) => p.url === r?.url)
    const page = named && squash(named.text).includes(q) ? named : pages.find((p) => squash(p.text).includes(q))
    if (!page) return none
    return { section: s.section, label: s.label, offered: answer === 'yes', quote, url: page.url }
  })
}

/** The model's sections at another address, kept only where the quote is
 *  on a page; the address too, when given, must be on that page. */
export function tidyElsewhere(raw: unknown, sections: readonly { section: string; label: string }[], pages: readonly SectionPage[]): ElsewhereSection[] {
  const given = raw && typeof raw === 'object' && Array.isArray((raw as { elsewhere?: unknown }).elsewhere) ? ((raw as { elsewhere: unknown[] }).elsewhere as Record<string, unknown>[]) : []
  const out: ElsewhereSection[] = []
  for (const r of given) {
    const s = sections.find((x) => x.section === r?.section)
    const quote = typeof r?.quote === 'string' ? r.quote.trim() : ''
    const place = typeof r?.place === 'string' ? r.place.trim() : ''
    const address = typeof r?.address === 'string' && r.address.trim() ? r.address.trim() : null
    if (!s || quote.length < 3 || !place) continue
    const q = squash(quote)
    const named = pages.find((p) => p.url === r.url)
    const page = named && squash(named.text).includes(q) ? named : pages.find((p) => squash(p.text).includes(q))
    if (!page) continue
    out.push({ section: s.section, label: s.label, place, address: address && squash(page.text).includes(squash(address)) ? address : null, quote, url: page.url })
  }
  return out
}

/** Max characters of one page sent; a mikvah's pages are short. */
const PAGE_CHARS = 12_000

export async function readSectionsOffered(
  name: string,
  sections: readonly { section: string; label: string }[],
  pages: readonly SectionPage[],
  { apiKey, address, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { apiKey: string; address?: string | null; model?: string; fetchImpl?: typeof fetch },
): Promise<SectionsRead> {
  const usable = pages.filter((p) => p.text.trim())
  if (!sections.length || !usable.length) return { sections: tidySections(null, sections, []), elsewhere: [] }
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      reasoning_effort: EFFORT,
      messages: [
        { role: 'system', content: PROMPT },
        {
          role: 'user',
          content: [
            `Place: ${name}`,
            address ? `Its address: ${address}` : `Its address: the one the first page gives for it`,
            `Sections: ${sections.map((s) => `"${s.section}" (${s.label})`).join(', ')}`,
            '',
            ...usable.map((p) => `Page ${p.url}:\n${p.text.slice(0, PAGE_CHARS)}`),
          ].join('\n\n'),
        },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  })
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
  if (!res.ok) throw new Error(`Sections reader: ${res.status} ${body.error?.message ?? ''}`.trim())
  let raw: unknown = null
  try {
    raw = JSON.parse(body.choices?.[0]?.message?.content ?? 'null')
  } catch {
    raw = null
  }
  return { sections: tidySections(raw, sections, usable), elsewhere: tidyElsewhere(raw, sections, usable) }
}
