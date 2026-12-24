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
import type { OnAList } from './movementLists'

export const MOVEMENT_PROMPT = `You are reading a synagogue's own website. Say its denomination and its nusach (the prayer rite it davens), choosing only from the lists given, and only when the site's words say so: "an Orthodox congregation", "affiliated with the OU" (Orthodox), "USCJ" (Conservative), "URJ" (Reform), "Reconstructing Judaism" (Reconstructionist), "Chabad-Lubavitch" (Orthodox, and Ari (Chabad) nusach), "nusach Sefard", "Sephardic tradition", "Spanish and Portuguese" (Sephardi (Edot HaMizrach)). The nusach is the rite of its main services: a Sephardic or other minyan it holds beside its main one ("Sephardic Minyan, 9:00"), or a line of its history ("founded as an Ashkenazic congregation"), doesn't say it, and a shul whose minyanim use different rites has none to give. Never from what you know of the shul. If the site doesn't say, give "". Quote the words each comes from.

Answer as JSON: {"denomination":"one of the list or \\"\\"","denomination_quote":"...","nusach":"one of the list or \\"\\"","nusach_quote":"..."}`

/** The nusachs offered when a community's page has no Nusach field. */
export const USUAL_NUSACHS = ['Ashkenaz', 'Sefard', 'Ari (Chabad)', 'Sephardi (Edot HaMizrach)']

export type MovementAsk = { name: string; address: string; denoms: readonly string[]; nusachs: readonly string[]; /** The site's pages, as words. */ parts: readonly string[]; /** The hosts those pages link out to. */ links?: readonly string[]; /** Its place on a movement's own list of shuls, matched by website (movementLists.ts). */ listed?: OnAList | null }
export type MovementRead = { denomination: string; denominationQuote: string; denominationWhy: string; nusach: string; nusachQuote: string; nusachWhy: string }

// ── What needs no reading (Dec 23) ───────────────────────────────────────────
// About four shuls in ten came back with no denomination: the reader looks
// only for the site's words, and a Young Israel's or a Chabad house's site
// rarely says "Orthodox". The user, Dec 23: "I'd love to remove the silence
// if possible." Two signs code can read, neither a guess from practice:
// the shul's name, and a link from its site to its movement's own body.

/** A name that says the movement. Not "Agudath Israel": old Conservative
 *  shuls carry that name too. */
const NAME_SAYS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:young israel|chabad|lubavitch|orthodox)\b/i, 'orthodox'],
  [/\breconstructionist\b/i, 'reconstructionist'],
  [/\breform\b/i, 'reform'],
  [/\bconservative\b/i, 'conservative'],
]
/** A movement's own site. Not chabad.org, which every kind of shul links
 *  for its articles, nor the OU's kosher site. */
const LINK_SAYS: readonly (readonly [RegExp, string])[] = [
  [/(?:^|\.)(?:ou\.org|youngisrael\.org)$/i, 'orthodox'],
  [/(?:^|\.)uscj\.org$/i, 'conservative'],
  [/(?:^|\.)urj\.org$/i, 'reform'],
  [/(?:^|\.)(?:reconstructingjudaism\.org|jewishrecon\.org)$/i, 'reconstructionist'],
]
const choice = (movement: string, choices: readonly string[]) => choices.find((c) => c.trim().toLowerCase() === movement) ?? ''

/** The movement a shul's name says, as the field's choice; '' when it says
 *  none, or two. */
export function movementInName(name: string, denoms: readonly string[]): string {
  const said = NAME_SAYS.filter(([words]) => words.test(name)).map(([, m]) => m)
  return said.length === 1 ? choice(said[0], denoms) : ''
}

/** The movement whose own site a shul's pages link to, and that host; ''
 *  when they link to none, or to two movements' (a page of links). */
export function movementInLinks(links: readonly string[] | undefined, denoms: readonly string[]): { value: string; host: string } {
  const found = new Map<string, string>()
  for (const l of links ?? []) {
    const host = l.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].toLowerCase()
    const m = LINK_SAYS.find(([h]) => h.test(host))?.[1]
    if (m && !found.has(m)) found.set(m, host)
  }
  if (found.size !== 1) return { value: '', host: '' }
  const [[m, host]] = [...found]
  return { value: choice(m, denoms), host: choice(m, denoms) ? host : '' }
}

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
  const d: { value: string; why: string; quote?: string } = stands(r.denomination, r.denomination_quote, ask.denoms)
  const nusachs = ask.nusachs.length ? ask.nusachs : USUAL_NUSACHS
  const n: { value: string; why: string; quote?: string } = stands(r.nusach, r.nusach_quote, nusachs)
  // Sephardic is a rite, not a movement: "a proud Sephardic house of
  // worship" came back as the denomination Other (Dec 23).
  if (d.value && !['orthodox', 'conservative', 'reform', 'reconstructionist'].includes(d.value.trim().toLowerCase()) && /\bseph?ard|\bmizrah|\bedot\b/i.test(r.denomination_quote ?? '')) {
    d.why = ` (it said ${d.value}, on words about the rite: “${r.denomination_quote ?? ''}”)`
    d.value = ''
  }
  // Nobody's site says "we are Other": it is the choice a person makes when
  // none fits. Both wrong answers of the two set-aside batches were Other
  // (a church Google lists as a synagogue; a Sephardic Orthodox shul).
  if (d.value.trim().toLowerCase() === 'other') {
    d.why = ' (it said Other, which a site’s words can’t say)'
    d.value = ''
  }
  const named = movementInName(ask.name, ask.denoms)
  const linked = movementInLinks(ask.links, ask.denoms)
  if (named && d.value && d.value !== named) {
    d.why = ` (the name says ${named}, the site’s words ${d.value})`
    d.value = ''
  } else if (named && !d.value) {
    d.value = named
    d.quote = `its name, ${ask.name}`
    d.why = ''
  } else if (!d.value && linked.value) {
    d.value = linked.value
    d.quote = `its site links to ${linked.host}`
    d.why = ''
  }
  // Its movement's own list has it (movementLists.ts): that fills a
  // silence the site, the name and the links leave. Against the site's
  // own words, or the name, neither stands: a person decides.
  const listed = ask.listed ? choice(ask.listed.movement, ask.denoms) : ''
  if (listed && ask.listed && d.value && d.value !== listed) {
    d.why = ` (${ask.listed.list} has it, as ${ask.listed.as}; the ${named === d.value ? 'name says' : 'site says'} ${d.value})`
    d.value = ''
  } else if (listed && ask.listed && !d.value && !d.why.startsWith(' (the name says')) {
    d.value = listed
    d.quote = `on ${ask.listed.list}, as ${ask.listed.as}`
    d.why = ''
  }
  // A Chabad house davens the Chabad rite.
  const ari = /\b(?:chabad|lubavitch)\b/i.test(ask.name) ? (nusachs.find((c) => /\bari\b/i.test(c)) ?? '') : ''
  if (ari && !n.value) {
    n.value = ari
    n.quote = `its name, ${ask.name}`
    n.why = ''
  }
  return { denomination: d.value, denominationQuote: d.value ? (d.quote ?? r.denomination_quote ?? '') : '', denominationWhy: d.why, nusach: n.value, nusachQuote: n.value ? (n.quote ?? r.nusach_quote ?? '') : '', nusachWhy: n.why }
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

/** How many readings are asked, and joined. */
export const MOVEMENT_READINGS = 3

/** What most of several readings said, field by field: an answer one
 *  reading gave and the others didn't is not kept. Rodeph Shalom's saved
 *  pages read Reform three times in one run and not at all in the next
 *  (Dec 23); a line most readings give is the hours reader's rule too. */
export function agreedMovement(reads: readonly MovementRead[]): MovementRead {
  const most = (value: (r: MovementRead) => string) => {
    const counts = new Map<string, number>()
    for (const r of reads) if (value(r)) counts.set(value(r), (counts.get(value(r)) ?? 0) + 1)
    const [top] = [...counts].sort((a, b) => b[1] - a[1])
    return top && top[1] * 2 > reads.length ? reads.find((r) => value(r) === top[0])! : null
  }
  const d = most((r) => r.denomination)
  const n = most((r) => r.nusach)
  const said = (value: (r: MovementRead) => string) => [...new Set(reads.map(value).filter(Boolean))]
  return {
    denomination: d?.denomination ?? '',
    denominationQuote: d?.denominationQuote ?? '',
    denominationWhy: d ? '' : said((r) => r.denomination).length ? ` (the readings didn’t agree: ${said((r) => r.denomination).join(', ')} in fewer than half)` : (reads[0]?.denominationWhy ?? ''),
    nusach: n?.nusach ?? '',
    nusachQuote: n?.nusachQuote ?? '',
    nusachWhy: n ? '' : said((r) => r.nusach).length ? ` (the readings didn’t agree: ${said((r) => r.nusach).join(', ')} in fewer than half)` : (reads[0]?.nusachWhy ?? ''),
  }
}

/** A site's pages read several times, and what most readings said. */
export async function readMovementAgreed(ask: MovementAsk, opts: { apiKey: string; model?: string; fetchImpl?: typeof fetch; readings?: number }): Promise<MovementRead> {
  const got = await Promise.all(Array.from({ length: opts.readings ?? MOVEMENT_READINGS }, () => readMovement(ask, opts).catch(() => null)))
  const came = got.filter((r): r is MovementRead => !!r)
  if (!came.length) throw new Error('no reading came back')
  return agreedMovement(came)
}
