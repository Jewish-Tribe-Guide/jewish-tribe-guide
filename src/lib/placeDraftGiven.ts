// ── What an admin gave, and what a site's pages say by code (Dec 24) ──────
// The draft's parts that read words without the AI (placeDraft.ts): what
// kind of thing was typed, a website's own name, the pages a site keeps
// its About and its menu on, and whether an agency's list names a place.

/** One thing given: a website, a Google Maps link, or a name. */
export type Given = { kind: 'website'; url: string } | { kind: 'maps'; url: string } | { kind: 'name'; name: string }

const ADDRESS = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[/?#]\S*)?$/i
const MAPS_HOST = /^(?:maps\.app\.goo\.gl|goo\.gl|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+)$/i

export function readGiven(raw: string): Given | null {
  const said = raw.trim()
  if (!said) return null
  if (ADDRESS.test(said)) {
    try {
      const url = new URL(/^https?:\/\//i.test(said) ? said : `https://${said}`)
      const maps = MAPS_HOST.test(url.hostname) && (!/google\./i.test(url.hostname) || /^maps\./i.test(url.hostname) || url.pathname.startsWith('/maps'))
      return { kind: maps ? 'maps' : 'website', url: url.toString() }
    } catch {
      /* a name with a dot in it */
    }
  }
  return { kind: 'name', name: said.replace(/\s+/g, ' ') }
}

/** A few places given at once, one to a line; at most MAX_GIVEN. */
export const MAX_GIVEN = 10
export function splitGiven(raw: string): string[] {
  return [...new Set(raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))].slice(0, MAX_GIVEN)
}

/** The place a Google Maps link names ("/maps/place/Made-up+Grill/@…",
 *  or "?q=Made-up Grill"), or null when it names none (a short link is
 *  followed to its long one first, by the caller). */
export function mapsName(url: string): string | null {
  try {
    const u = new URL(url)
    const inPath = u.pathname.match(/\/maps\/place\/([^/@]+)/)?.[1]
    const said = inPath ?? u.searchParams.get('q') ?? u.searchParams.get('query')
    const name = said ? decodeURIComponent(said.replace(/\+/g, ' ')).trim() : ''
    // Coordinates alone name nothing.
    return name && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name) ? name : null
  } catch {
    return null
  }
}

const unescape = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;|&rsquo;|&#8217;/g, '’').replace(/&quot;/g, '"').replace(/&ndash;|&#8211;/g, '–').replace(/&mdash;|&#8212;/g, '—').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const PAGE_WORD = /^(?:home(?:\s*page)?|welcome|about(?: us)?|main|index|official (?:web)?site|contact(?: us)?)$/i

/** A website's own name for itself: what it gives link previews, else its
 *  title without the page's name ("Home | Made-up Shul" → "Made-up
 *  Shul"). '' when it says none. */
export function siteName(html: string): string {
  const meta = html.match(/<meta\b[^>]*property\s*=\s*["']og:site_name["'][^>]*>/i)?.[0].match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  const og = unescape(meta?.[1] ?? meta?.[2] ?? '')
  if (og) return og
  const title = unescape(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const parts = title.split(/\s+[|–—·:-]\s+/).map((p) => p.trim()).filter((p) => p && !PAGE_WORD.test(p))
  return parts[0] ?? ''
}

/** The same website: its host, "www." or not. */
export function sameSite(a: string | null | undefined, b: string | null | undefined): boolean {
  const host = (u: string | null | undefined) => {
    if (!u?.trim()) return null
    try {
      return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase()
    } catch {
      return null
    }
  }
  return !!host(a) && host(a) === host(b)
}

/** What a shul's links say when they lead to who it is and how it davens;
 *  a food place's, to what it is and what it serves. */
export const SHUL_ABOUT_LINKS: readonly RegExp[] = [/about|our[- ]story|who[- ]we|mission|history/i, /daven|services|minyan|prayer|worship|schedule/i]
export const FOOD_ABOUT_LINKS: readonly RegExp[] = [/about|our[- ]story|who[- ]we/i, /menu/i]

/** A site's own pages its home page links to, one for each thing wanted,
 *  by the link's words or its address. Never a file, never another site. */
export function linkedPages(html: string, base: string, wants: readonly RegExp[]): string[] {
  const out: string[] = []
  for (const want of wants) {
    for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = m[2].replace(/<[^>]+>/g, ' ')
      if (!want.test(label) && !want.test(m[1])) continue
      try {
        const u = new URL(m[1].replace(/&amp;/g, '&'), base)
        if (!/^https?:$/.test(u.protocol) || u.host !== new URL(base).host || /\.(pdf|jpe?g|png)$/i.test(u.pathname) || u.toString() === base) continue
        if (!out.includes(u.toString())) {
          out.push(u.toString())
          break
        }
      } catch {
        /* not a link */
      }
    }
  }
  return out
}

/** The other sites a page links out to: a link to its movement's own site
 *  says the movement (movementInLinks). */
export function outLinks(html: string, base: string): string[] {
  let own = ''
  try {
    own = new URL(base).host.replace(/^www\./, '').toLowerCase()
  } catch {
    return []
  }
  const out = new Set<string>()
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"'#\s]+)["']/gi)) {
    try {
      const h = new URL(m[1]).host.toLowerCase()
      if (h.replace(/^www\./, '') !== own) out.add(h)
    } catch {
      /* not a link */
    }
  }
  return [...out]
}

const plain = (s: string) => s.toLowerCase().replace(/[’'`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

/** Whether an agency's list names the place: its whole name, in the
 *  list's words. Only a name long enough to be its own (two words, or
 *  eight letters): "Zoe" is in "Zoe's Kitchen" and in many another. */
export function listNames(listText: string, name: string): boolean {
  const n = plain(name)
  if (n.length < 8 && n.split(' ').length < 2) return false
  return ` ${plain(listText)} `.includes(` ${n} `)
}

/** The field's choice an agency is, by its name: the choice's own words
 *  in the agency's, or the agency's in the choice's ("Keystone-K" for
 *  "Keystone-K Kosher Supervision"). '' when it's none of them: a
 *  hechsher is never written that the page's admin hasn't listed. */
export function agencyChoice(agency: string, options: readonly { value: string; label?: string }[]): string {
  const said = plain(agency)
  if (!said) return ''
  for (const o of options) {
    for (const words of [o.label, o.value]) {
      const w = plain(words ?? '')
      if (w.length >= 3 && (said === w || ` ${said} `.includes(` ${w} `) || ` ${w} `.includes(` ${said} `))) return o.value
    }
  }
  return ''
}

const STREET_WORD = /^(?:n|s|e|w|ne|nw|se|sw|north|south|east|west|st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|pl|place|ct|court|pike|hwy|highway|pkwy|parkway)\.?$/i

/** Whether a site's own page gives this street address: its number, with
 *  the street's own name within a few words after it ("1500 Walnut
 *  Street" for "1500 Walnut St, Philadelphia, PA"). A place Google has
 *  under another web address is the same place when its own site says
 *  it's at Google's address. */
export function pageGivesAddress(pageText: string, address: string | null | undefined): boolean {
  const first = address?.split(',')[0]?.trim() ?? ''
  const number = first.match(/^(\d+)/)?.[1]
  const street = first.replace(/^\d+[a-z]?(?:-\d+[a-z]?)?\s+/i, '').split(/\s+/).find((w) => !STREET_WORD.test(w) && /[a-z]/i.test(w))
  if (!number || !street) return false
  const word = street.toLowerCase().replace(/[^a-z0-9]/g, '')
  const text = pageText.toLowerCase()
  for (const m of text.matchAll(new RegExp(`\\b${number}\\b`, 'g'))) {
    if (text.slice(m.index, m.index + 60).replace(/[^a-z0-9 ]/g, '').split(/\s+/).slice(1, 5).includes(word)) return true
  }
  return false
}

/** Whether an address is a calendar's or an events page's, by what it's
 *  called: "/calendar", "/events", "/upcoming-events", an .ics file, a
 *  Google Calendar. A shul's home page with events on it is the shul. */
export function isCalendarAddress(url: string): boolean {
  try {
    const u = new URL(url)
    return /^calendar\.google\./i.test(u.hostname) || /\.ics$/i.test(u.pathname) || /(^|[/_-])(calendar|events?|upcoming)([/_.-]|$)/i.test(u.pathname)
  } catch {
    return false
  }
}

// ── A name given, and the place found for it (Dec 24) ─────────────────────
// The Add box took "The Far Rockaway - Lawrence Community Mikvah" for
// "Agudas Achim Lawrence Mikvah": Google Maps has no such place, offered a
// neighbour, and one shared word ("Lawrence") was enough. A place found by
// name has to carry the name's own words.

/** Words that say what kind of place it is, not which one. */
const KIND_WORD = /^(?:mikva|mikvah|mikveh|mikvaos|mikvaot|shul|synagogue|congregation|cong|temple|kehilla|kehillah|restaurant|cafe|kosher|community|center|centre|jewish|the|and|inc|llc)$/
/** One spelling for the commonest two-way words, and "th" for "s". */
function fold(word: string): string {
  const w = word.toLowerCase().replace(/[’']/g, '')
  if (/^(?:beth|bais|beis|bet|beit)$/.test(w)) return 'beis'
  if (/^b?nei$|^bnai$/.test(w)) return 'bnai'
  if (/^aguda(?:th|s|t)$/.test(w)) return 'agudas'
  return w.replace(/th$/, 's')
}
const nameWords = (name: string) => [...new Set((name.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]{3,}/g) ?? []).map(fold))]

/** The words of a name given that say which place it is: not its kind
 *  ("Mikvah"), and not where it is (a word of the place's own address or
 *  of the community's name, which an admin types after the name). */
export function ownWords(asked: string, where: { address?: string | null; region?: string | null } = {}): string[] {
  const there = new Set(nameWords(`${where.address ?? ''} ${where.region ?? ''}`))
  return nameWords(asked.split(',')[0]).filter((w) => !KIND_WORD.test(w) && !there.has(w))
}

/** Whether a place found carries the name given: every one of its own
 *  words for a name of one or two, most of them (three of four, two of
 *  three) for a longer one, to allow a "The" or an "of the" spelled out.
 *  A name with no words of its own ("Lawrence Mikvah") is matched by its
 *  whole text, as before. */
export function nameCarries(foundName: string, asked: string, where: { address?: string | null; region?: string | null } = {}): boolean {
  const own = ownWords(asked, where)
  const has = new Set(nameWords(foundName))
  if (own.length === 0) {
    const all = nameWords(asked.split(',')[0])
    return all.length > 0 && all.every((w) => has.has(w))
  }
  const found = own.filter((w) => has.has(w)).length
  return own.length <= 2 ? found === own.length : found >= Math.ceil(own.length * 0.6)
}

/** A street address a page gives for itself: a number, a street, a town,
 *  a state and a zip ("200 Broadway, Lawrence, NY 11559"). The first one;
 *  null when the page gives none. */
export function addressOnPage(pageText: string): string | null {
  const end = String.raw`,?\s+([A-Z]{2})\.?,?\s+(\d{5})(?:-\d{4})?\b`
  const number = String.raw`\b(\d{1,5}(?:-\d{1,4})?\s+`
  // "200 Broadway, Lawrence, NY 11559": a comma ends the street.
  const comma = pageText.match(new RegExp(`${number}[A-Za-z0-9][A-Za-z0-9 .’'-]{1,40}?),\\s*([A-Z][A-Za-z .’'-]{1,28}?)${end}`))
  // "12 Oak Street Rivertown NY 11000": the street's own word ends it.
  const typed = pageText.match(new RegExp(`${number}[A-Za-z0-9][A-Za-z0-9 .’'-]{0,36}?\\b(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Pl|Place|Ct|Court|Pike|Hwy|Highway|Pkwy|Parkway|Tpke|Turnpike)\\b\\.?)\\s+([A-Z][A-Za-z .’'-]{1,28}?)${end}`))
  const first = [comma, typed].filter((m): m is RegExpMatchArray => !!m).sort((x, y) => (x.index ?? 0) - (y.index ?? 0))[0]
  return first ? `${first[1].trim()}, ${first[2].trim()}, ${first[3]} ${first[4]}` : null
}

/** Sites that list places and aren't any one place's own: a web search
 *  for a place's website must never come back with one. */
const NOT_ITS_OWN = /(?:^|\.)(?:facebook|instagram|x|twitter|tiktok|youtube|linkedin|yelp|tripadvisor|google|goo|apple|mapquest|yellowpages|foursquare|doordash|ubereats|grubhub|seamless|opentable|wikipedia|totallyjewishtravel|mikvah|godaven|shulspace|ou|chabad|nextdoor|bbb|zoominfo|manta)\.(?:com|org|net|gl)$/i

/** The one web address in what a search answered, when it could be a
 *  place's own site; null for none, or for a directory or a social page. */
export function ownSiteFrom(answer: string): string | null {
  const m = answer.match(/https?:\/\/[^\s<>"')\]]+/i)
  if (!m) return null
  try {
    const u = new URL(m[0].replace(/[.,;]+$/, ''))
    if (NOT_ITS_OWN.test(u.hostname)) return null
    u.search = ''
    u.hash = ''
    return u.toString()
  } catch {
    return null
  }
}
