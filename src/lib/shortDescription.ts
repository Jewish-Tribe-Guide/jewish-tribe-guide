// ── A food place's Short Description and Meat/Dairy, drafted from its own
// website (Dec 21–22) ──────────────────────────────────────────────────────
// The AI drafts the few words under a place's name from its site, Google's
// summary and what its kosher list calls it; code drops a draft the
// place's own name or its list contradicts, and keeps Meat/Dairy/Parve only
// as one of the three on words that are on the site (quoteCheck.ts). Until
// Dec 22 this lived in the trial script (scripts/trial/foodSites.mts); it
// is here so the same reading can be run again over saved pages
// (scripts/exam/fields.mts).

import { contradicted, oneOf, quoteOn } from './quoteCheck'
import { DEFAULT_READER_MODEL } from './readQuestion'

export const SHORT_PROMPT = `You write the Short Description for a kosher food place's listing on a community guide: a few words shown under its name, at most 27 characters, saying what kind of place it is. Title Case, no period, no "kosher" (every place here is), no city. Examples people wrote:
{EXAMPLES}

You get the place's name, Google's one-line summary and kinds of place if any, the kind its kosher list gives if any, and the words of its own website. Draft from those only; never from what you know of the place.

Also say whether the place is Meat, Dairy or Parve, only if the website's words say so: "dairy restaurant", "fleishig", "milchig", "cholov Yisroel", "pareve bakery", "a meat restaurant". A menu with cheese or with meat is not enough; the site has to say it. Quote the words.

Answer as JSON: {"short_description":"...","short_from":"which of the inputs it came from, few words","food_type":"Meat"|"Dairy"|"Parve"|"","food_type_quote":"the site's words, or empty"}`

export type ShortAsk = {
  name: string
  /** Google's one-line summary and kinds of place, if any. */
  summary: string | null
  kinds: readonly string[]
  /** What its kosher list calls it, and Meat/Dairy there, if it's from a list. */
  listStoreType: string
  listFoodType: string
  /** The site's pages, as words. */
  parts: readonly string[]
  /** Short descriptions people wrote, as "- Name: words" lines. */
  examples: string
}
export type ShortRead = { short: string; from: string; foodType: string; foodTypeQuote: string; foodTypeSaid: string }

export function shortMessages(ask: ShortAsk): { role: 'system' | 'user'; content: string }[] {
  return [
    { role: 'system', content: SHORT_PROMPT.replace('{EXAMPLES}', ask.examples) },
    {
      role: 'user',
      content: [`Name: ${ask.name}`, `Google's summary: ${ask.summary ?? '(none)'}`, `Google's kinds: ${ask.kinds.join(', ') || '(none)'}`, `Its kosher list calls it: ${ask.listStoreType || '(nothing)'}`, `Website words:\n${ask.parts.join('\n\n---\n\n') || '(no website read)'}`].join('\n'),
    },
  ]
}

/** The AI's answer, kept to what holds up. A draft the place's own name
 *  or its list contradicts doesn't stand: `short` is empty and `from` says
 *  why. `foodTypeSaid` is what it answered when the words weren't on the site. */
export function tidyShort(raw: unknown, ask: ShortAsk): ShortRead {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { short_description?: string; short_from?: string; food_type?: string; food_type_quote?: string }
  const drafted = (r.short_description ?? '').trim()
  const clash = drafted ? contradicted(drafted, { name: ask.name, foodType: ask.listFoodType }) : null
  const said = oneOf(r.food_type, ['Meat', 'Dairy', 'Parve']) ?? ''
  const foodType = said && quoteOn(r.food_type_quote, [...ask.parts]) === 'on' ? said : ''
  return {
    short: clash ? '' : drafted,
    from: clash ? `not kept: “${drafted}” (${r.short_from || '?'}), but ${clash}` : r.short_from || '?',
    foodType,
    foodTypeQuote: r.food_type_quote ?? '',
    foodTypeSaid: said,
  }
}

/** One reading. */
export async function readShort(ask: ShortAsk, { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { apiKey: string; model?: string; fetchImpl?: typeof fetch }): Promise<ShortRead> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: shortMessages(ask) }),
    signal: AbortSignal.timeout(120_000),
  })
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
  if (!res.ok) throw new Error(body.error?.message ?? String(res.status))
  return tidyShort(JSON.parse(body.choices?.[0]?.message?.content ?? '{}'), ask)
}
