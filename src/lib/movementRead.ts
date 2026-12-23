// ── A shul's denomination and nusach, from its own website (Dec 21–22) ────
// The user, Dec 21: "Also nussach and denomination for minyan if possible."
// The AI picks from the field's own choices and quotes the site; code keeps
// an answer only as one of the choices (a movement's own body counts as the
// movement, quoteCheck.ts) on words that are on the site. Until Dec 22
// this lived in the trial script (scripts/trial/shulNusach.mts); it is
// here so the same reading can be run again over saved pages
// (scripts/exam/fields.mts).

import { oneOf, quoteOn } from './quoteCheck'
import { DEFAULT_READER_MODEL } from './readQuestion'

export const MOVEMENT_PROMPT = `You are reading a synagogue's own website. Say its denomination and its nusach (the prayer rite it davens), choosing only from the lists given, and only when the site's words say so: "an Orthodox congregation", "affiliated with the OU" (Orthodox), "USCJ" (Conservative), "URJ" (Reform), "Reconstructing Judaism" (Reconstructionist), "Chabad-Lubavitch" (Orthodox, and Ari (Chabad) nusach), "nusach Sefard", "Sephardic tradition", "Spanish and Portuguese" (Sephardi (Edot HaMizrach)). The nusach is the rite of its main services: a Sephardic or other minyan it holds beside its main one ("Sephardic Minyan, 9:00"), or a line of its history ("founded as an Ashkenazic congregation"), doesn't say it, and a shul whose minyanim use different rites has none to give. Never from what you know of the shul. If the site doesn't say, give "". Quote the words each comes from.

Answer as JSON: {"denomination":"one of the list or \\"\\"","denomination_quote":"...","nusach":"one of the list or \\"\\"","nusach_quote":"..."}`

/** The nusachs offered when a community's page has no Nusach field. */
export const USUAL_NUSACHS = ['Ashkenaz', 'Sefard', 'Ari (Chabad)', 'Sephardi (Edot HaMizrach)']

export type MovementAsk = { name: string; address: string; denoms: readonly string[]; nusachs: readonly string[]; /** The site's pages, as words. */ parts: readonly string[] }
export type MovementRead = { denomination: string; denominationQuote: string; denominationWhy: string; nusach: string; nusachQuote: string; nusachWhy: string }

export function movementMessages(ask: MovementAsk): { role: 'system' | 'user'; content: string }[] {
  const nusachs = ask.nusachs.length ? ask.nusachs : USUAL_NUSACHS
  return [
    { role: 'system', content: MOVEMENT_PROMPT },
    { role: 'user', content: `Shul: ${ask.name}, ${ask.address}\nDenominations to choose from: ${ask.denoms.join(' | ')}\nNusachs to choose from: ${nusachs.join(' | ')}\n\nWebsite words:\n${ask.parts.join('\n\n---\n\n')}` },
  ]
}

/** The AI's answer, kept to what holds up: one of the choices, on words
 *  that are on the site. `why` says what was thrown out. */
export function tidyMovement(raw: unknown, ask: MovementAsk): MovementRead {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { denomination?: string; denomination_quote?: string; nusach?: string; nusach_quote?: string }
  const stands = (answer: string | undefined, quote: string | undefined, choices: readonly string[]) => {
    const one = oneOf(answer, choices)
    if (!(answer ?? '').trim()) return { value: '', why: '' }
    if (!one) return { value: '', why: ` (it said “${answer}”, not one of the choices)` }
    if (quoteOn(quote, [...ask.parts]) !== 'on') return { value: '', why: ` (it said ${one}, on words that aren’t on the site: “${quote ?? ''}”)` }
    return { value: one, why: '' }
  }
  const d = stands(r.denomination, r.denomination_quote, ask.denoms)
  const n = stands(r.nusach, r.nusach_quote, ask.nusachs.length ? ask.nusachs : USUAL_NUSACHS)
  return { denomination: d.value, denominationQuote: d.value ? (r.denomination_quote ?? '') : '', denominationWhy: d.why, nusach: n.value, nusachQuote: n.value ? (r.nusach_quote ?? '') : '', nusachWhy: n.why }
}

/** One reading of a site's pages. */
export async function readMovement(ask: MovementAsk, { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { apiKey: string; model?: string; fetchImpl?: typeof fetch }): Promise<MovementRead> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: movementMessages(ask) }),
    signal: AbortSignal.timeout(120_000),
  })
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
  if (!res.ok) throw new Error(body.error?.message ?? String(res.status))
  return tidyMovement(JSON.parse(body.choices?.[0]?.message?.content ?? '{}'), ask)
}
