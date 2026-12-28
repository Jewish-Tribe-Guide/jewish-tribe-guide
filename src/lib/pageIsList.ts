import { htmlToText } from './menuReader'
import { DEFAULT_READER_MODEL } from './readQuestion'

// ── Is this page a list of places? The AI reads, code checks (Dec 25) ──────
// Until now a page was a list when its own words held enough street
// addresses, or enough rows worded as one certifier words them
// (looksLikeList): a rule written around the first lists met. A list
// worded another way, or kept behind a link ("See Complete Listing", KCL's),
// was taken for one place. The user: "it doesn't consider it a list by it
// saying complete listing?" and "if we see something that lists more than
// one thing it's called a list".
//
// So the AI says which of three a page is: a list of places, a page that
// links to its list, or neither. It never supplies a fact: a list must
// name places that are on the page in those words, and a link must be one
// of the page's own. Anything else is "neither", and the page is one place
// as before.

/** A link on a page: where it goes and what it says. */
export type PageLink = { url: string; says: string }

/** What a page is. `file`: the list is a file (a PDF), which this path
 *  can't read yet. */
export type PageIs = { kind: 'list' } | { kind: 'links'; url: string; file: boolean } | { kind: 'place' }

/** Most links handed to the reader, and most of the page's words. */
const MAX_LINKS = 80
const MAX_TEXT = 12_000

/** Places a list must name, in the page's own words, to be one: more than
 *  one thing listed is a list (the user, Dec 25). Different names, so a
 *  restaurant's two branches are still one place. */
export const LIST_NAMES = 2

/** A page's links worth a look: each once, with the words it says. A link
 *  that says nothing (a picture, an icon) says its file's name. */
export function pageLinks(html: string, base: string): PageLink[] {
  const found = new Map<string, PageLink>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = htmlToText(m[2]).trim()
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue
    let url: URL
    try {
      url = new URL(href, base)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol)) continue
    url.hash = ''
    const says = htmlToText(m[3]).replace(/\s+/g, ' ').trim().slice(0, 80) || decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '').slice(0, 80)
    if (says && !found.has(url.toString())) found.set(url.toString(), { url: url.toString(), says })
  }
  return [...found.values()].slice(0, MAX_LINKS)
}

export function pageIsMessages(text: string, links: readonly PageLink[]): unknown[] {
  return [
    {
      role: 'system',
      content: `You are shown a web page's words and its links, and say which of three it is. Never work anything out, and never name anything that isn't on the page.

"list": the page itself lists more than one place: businesses, restaurants, shops, shuls or other establishments, each with its own name. A certifier's list of the places it certifies is one. Give "names": the names of three of the places exactly as the page writes them (two if it lists only two).
"links": the page doesn't list them itself, it is the site of a body whose own work is listing or certifying places (a kosher certifier, a directory, a guide), and one of its links goes to that list ("See Complete Listing", "Certified Establishments", "Directory"). Give "link": the number of that link. A shul, a school, a community centre, a museum or a business that has a list among its pages is not this: its site is its own, and it is "neither".
"neither": anything else. One place's own website is "neither", though it names its own branches, its staff, its sponsors, its menu or its events.

Answer in JSON: {"is":"list","names":["…","…","…"]} or {"is":"links","link":7} or {"is":"neither"}.`,
    },
    { role: 'user', content: `The page's words:\n${text.slice(0, MAX_TEXT)}\n\nIts links:\n${links.map((l, i) => `${i + 1}. ${l.says} (${l.url})`).join('\n') || '(none)'}` },
  ]
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim()

/** The reader's answer, checked: a list only when it names different
 *  places that are on the page in those words; a link only when it is one
 *  of the page's own. Anything else is one place. */
export function checkPageIs(raw: unknown, text: string, links: readonly PageLink[]): PageIs {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  if (o.is === 'list') {
    const words = plain(text)
    const names = new Set((Array.isArray(o.names) ? o.names : []).filter((n): n is string => typeof n === 'string' && plain(n).length >= 3).map(plain).filter((n) => words.includes(n)))
    return names.size >= LIST_NAMES ? { kind: 'list' } : { kind: 'place' }
  }
  if (o.is === 'links') {
    const link = typeof o.link === 'number' && Number.isInteger(o.link) ? links[o.link - 1] : undefined
    return link ? { kind: 'links', url: link.url, file: /\.pdf(?:[?#]|$)/i.test(link.url) } : { kind: 'place' }
  }
  return { kind: 'place' }
}

/** Asks the reader what a page is, and checks its answer. A reader that
 *  doesn't answer leaves the page one place, as it was before this. */
export async function readPageIs(text: string, links: readonly PageLink[], { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { apiKey: string; model?: string; fetchImpl?: typeof fetch }): Promise<PageIs> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: pageIsMessages(text, links) }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) return { kind: 'place' }
  const body = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[] }
  let raw: unknown = null
  try {
    raw = JSON.parse(body.choices?.[0]?.message?.content ?? '{}')
  } catch {}
  return checkPageIs(raw, text, links)
}

// ── Whose list is it? ──────────────────────────────────────────────────────
// A list is named for the body that keeps it, since its places take that
// name as their certifier. The name used to be the page's own title, and
// Washington's Vaad's list, on a page titled "Kashrus", put "Kashrus" on
// 28 places and into the guide's choices (Dec 26). The reader says whose
// list it is, in the page's own words; code keeps it only when those words
// are on the page.

export function listOwnerMessages(text: string): unknown[] {
  return [
    {
      role: 'system',
      content: `You are shown the words of a web page that lists places, or links to such a list: the places a kosher certifier certifies, or a directory someone keeps. Say whose list it is: the full name of the body that keeps or certifies it, exactly as the page writes it ("Vaad Harabanim of Greater Elmtown", "Elmtown Kosher"). Not a page's heading ("Kashrus", "Establishments", "Directory"), not a slogan, not one of the places. If the page doesn't name it, say null. Never work a name out.

Answer in JSON: {"who":"…"} or {"who":null}.`,
    },
    { role: 'user', content: text.slice(0, MAX_TEXT) },
  ]
}

/** The reader's answer, kept only when the page says it in those words,
 *  and it is a name: two words or more, of a sensible length. */
export function checkListOwner(raw: unknown, text: string): string | null {
  const who = raw && typeof raw === 'object' ? (raw as { who?: unknown }).who : null
  if (typeof who !== 'string') return null
  const name = who.trim().replace(/\s+/g, ' ')
  if (name.length < 5 || name.length > 80 || name.split(' ').length < 2) return null
  return plain(text).includes(plain(name)) ? name : null
}

export async function readListOwner(text: string, { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { apiKey: string; model?: string; fetchImpl?: typeof fetch }): Promise<string | null> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: listOwnerMessages(text) }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) return null
  const body = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[] }
  try {
    return checkListOwner(JSON.parse(body.choices?.[0]?.message?.content ?? '{}'), text)
  } catch {
    return null
  }
}

