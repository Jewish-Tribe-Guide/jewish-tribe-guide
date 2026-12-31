import { DEFAULT_READER_MODEL } from './readQuestion'
import type { ListRead, ListedPlace } from './placeListRead'

// ── Whose word a certifier's page is (Dec 31) ─────────────────────────────
// A place on a certifier's list has that certifier: the list is the
// certifier saying so, whether or not it writes "we certify these" (St.
// Louis's never does). But a certifier can also keep a page of what there
// is in the area. Rhode Island Kosher's names a bakery under another body,
// stores it calls not certified, and shops near Sharon it only recommends;
// all three of those were drafted as certified by Rhode Island Kosher
// (Providence's first draft). So the page is asked which it is. It is a
// guide only by its own words, copied and checked against the page, and
// only when two readings agree; then a place it doesn't say its owner
// certifies is given no certifier, and the admin is asked.

export const GUIDE_PROMPT = `You are given a web page that names places where kosher food is sold, who the page belongs to, and the places read from it, numbered.

There are two sorts of such pages.
(1) The owner's own list: the owner certifies kosher places and this is the list of them. Most certifiers' pages are this. They need not say "we certify these". All of these are ordinary on it: headings that only sort places (Restaurants, Bakeries, Supermarkets, a town); a place described without a word about its certification; a place of which only part is certified ("only the beer is certified", "the bakery only", "only items bearing our sticker"); a place that also has another body's certification beside the owner's; and a general notice that is about no place on the list ("do not assume a place is under our supervision unless it shows our certificate", "ask us about out-of-town caterers").
(2) A guide to what there is in an area. Its own words show that it also names places its owner doesn't certify: it says that places it names are certified by another body and not by the owner, or that shops it names are not certified, or that it gives places as information only.

If it is the owner's own list, answer {"guide_quote": "", "unsaid": []}.

If it is a guide, answer with:
- guide_quote: the page's own words that show it names places its owner doesn't certify, copied exactly as the page writes them, one phrase
- unsaid: the numbers of the places the page does NOT say the owner certifies. It says so for a place only when the place's own words, or the heading or sentence it is under, say the owner certifies or supervises it. A place it only describes or recommends is unsaid, and so is one it says somebody else certifies.

Answer as JSON.`

type Opts = { apiKey: string; model?: string; fetchImpl?: typeof fetch }

const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

/** Which of these places (by their place in the list) one reading of the
 *  page says its owner isn't said to certify: none on an owner's own list,
 *  or when the words given for its being a guide aren't the page's. */
async function askOnce(who: string, url: string, text: string, places: readonly ListedPlace[], { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: Opts): Promise<Set<number>> {
  const list = places.map((p, i) => `${i + 1}. ${[p.name, p.address].filter((x) => x?.trim()).join(', ')}`).join('\n')
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: GUIDE_PROMPT },
        { role: 'user', content: `The owner of the page: ${who} (${url})\n\nThe places read from it:\n${list}\n\nThe page:\n${text}` },
      ],
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  const raw = JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as { guide_quote?: unknown; unsaid?: unknown }
  const quote = typeof raw.guide_quote === 'string' ? bare(raw.guide_quote) : ''
  if (quote.length < 6 || !bare(text).includes(quote) || !Array.isArray(raw.unsaid)) return new Set()
  return new Set(raw.unsaid.map((n) => Number(n) - 1).filter((i) => Number.isInteger(i) && i >= 0 && i < places.length))
}

/** The same reading, with the places its page doesn't say its owner
 *  certifies marked (`unsaid`). A place the page names a certifier for is
 *  that certifier's, and isn't asked about. Two readings must agree; when
 *  neither could be had the list isn't taken as read whole. */
export async function markUnsaid(read: ListRead, who: string, url: string, text: string, opts: Opts): Promise<ListRead> {
  const open = read.places.filter((p) => !p.agency?.trim())
  if (!open.length) return read
  const got = (await Promise.allSettled([askOnce(who, url, text, open, opts), askOnce(who, url, text, open, opts)])).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  if (!got.length) return { ...read, whole: false }
  const unsaid = new Set(open.filter((_, i) => got.every((s) => s.has(i))))
  return unsaid.size ? { ...read, places: read.places.map((p) => (unsaid.has(p) ? { ...p, unsaid: true } : p)) } : read
}
