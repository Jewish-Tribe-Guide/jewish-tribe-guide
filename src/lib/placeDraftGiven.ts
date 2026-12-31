import { sameSpot } from './placeMatch'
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

/** A page's whole title, as written. */
export const pageTitle = (html: string) => unescape(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')

/** A website's own name for itself: what it gives link previews, else its
 *  title without the page's name ("Home | Made-up Shul" → "Made-up
 *  Shul"). '' when it says none. */
export function siteName(html: string): string {
  const meta = html.match(/<meta\b[^>]*property\s*=\s*["']og:site_name["'][^>]*>/i)?.[0].match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  const og = unescape(meta?.[1] ?? meta?.[2] ?? '')
  if (og) return og
  const title = pageTitle(html)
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
  const parts = first.replace(/^\d+[a-z]?(?:-\d+[a-z]?)?\s+/i, '').split(/\s+/)
  // A street named by one letter is its name, not a direction: "2801 N St
  // NW" is on N Street (Washington, Dec 26: flagged as another address).
  const street = parts.find((w) => !STREET_WORD.test(w) && /[a-z]/i.test(w)) ?? (/^[a-z]$/i.test(parts[0] ?? '') ? parts[0] : undefined)
  if (!number || !street) return false
  const word = street.toLowerCase().replace(/[^a-z0-9]/g, '')
  const text = pageText.toLowerCase()
  // A letter after the number is part of it: "1370B Lamberton Dr".
  for (const m of text.matchAll(new RegExp(`\\b${number}[a-z]?\\b`, 'g'))) {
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
  // What a list says of it in brackets isn't its name: "Navad Bakers
  // (formerly Buns Bakery)" (Providence's list, Dec 31).
  const name = asked.replace(/\([^)]*\)/g, ' ')
  return nameWords((name.trim() ? name : asked).split(',')[0]).filter((w) => !KIND_WORD.test(w) && !there.has(w))
}

/** Whether a place found carries the name given: every one of its own
 *  words for a name of one or two, most of them (three of four, two of
 *  three) for a longer one, to allow a "The" or an "of the" spelled out,
 *  and always the word the name begins with.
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
  // The word a name begins with is the one that says which place it is:
  // "Zayde's NYC Deli" is not "NYC Deli & Market", though that has two of
  // its three words (a city never read, Dec 26: a corner shop was drafted
  // for a kosher deli, with nothing to say it might be wrong).
  // Not "The", "A" or "An", which a list writes and Google leaves off: with
  // those counted, "The Pit Barrel Poultry Company" wasn't Google's "Pit
  // Barrel Poultry Co" (Washington's list, Dec 26, the day this was added).
  const first = own.find((w) => !/^(?:the|and|for|von|van|del|los|las)$/.test(w))
  if (first && !has.has(first)) return false
  return own.length <= 2 ? found === own.length : found >= Math.ceil(own.length * 0.6)
}

/** Whether a place found is the one given by a name and its address (a
 *  list's row): at the address given, and carrying the word the name
 *  begins with. A list writes a name out ("Holy Chow Kosher Chinese
 *  Takeout", "Signature Catering") where Maps has it short or spelled its
 *  own way ("Holy Chow!", "Signature Caterers"); the address settles it
 *  (Washington's directory, Dec 26: five such places were left off Maps). */
export function carriesAt(foundName: string, foundAddress: string | null | undefined, asked: string, where: { region?: string | null } = {}): boolean {
  const [name, ...rest] = asked.split(',')
  const at = rest.join(',').trim()
  if (!at || !foundAddress || !sameSpot(at, foundAddress)) return false
  const first = ownWords(name, where).find((w) => !/^(?:the|and|for)$/.test(w))
  return !!first && nameWords(foundName).some((w) => w === first || (first.length >= 5 && (w.startsWith(first.slice(0, 5)) || first.startsWith(w.slice(0, 5)))))
}

const STREET_END = String.raw`(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Pl|Place|Ct|Court|Pike|Hwy|Highway|Pkwy|Parkway|Tpke|Turnpike)`

/** A street address a page gives: a number, a street, a town and a state,
 *  with a zip or without ("200 Broadway, Lawrence, NY 11559"; "200
 *  Broadway Lawrence, NY"). The first one; null when the page gives none.
 *
 *  `after`: the place's name. A page that lists several places (a shul's
 *  page of the mikvahs near it: aalawrence.org/mikvah.html, Dec 24) gives
 *  each one's address after its name, so the address taken is the first
 *  one after the name's own words, and near them, never another place's. */
export function addressOnPage(pageText: string, after?: string): string | null {
  let text = pageText
  if (after) {
    const own = ownWords(after)
    if (own.length === 0) return null
    // Where the page names it: its first own word, and its second soon
    // after (a page may say "the Ohr Madeup mikvah" for "Ohr Madeup
    // Elmtown Mikvah").
    const [first, second] = own.map((w) => w.replace(/s$/, '(?:s|th)'))
    const at = text.toLowerCase().replace(/[’']/g, '').search(new RegExp(second ? String.raw`\b${first}\b[^.]{0,40}?\b${second}\b` : String.raw`\b${first}\b`))
    if (at < 0) return null
    // Far enough to pass a welcome and reach "Location" (a mikvah's own
    // page, Dec 26), near enough to stay with this place on a page of several.
    text = text.slice(at, at + 420)
  }
  const number = String.raw`\b(\d{1,5}(?:-\d{1,4})?[A-Z]?\s+`
  const town = String.raw`([A-Z][A-Za-z.’'-]{1,20}(?:\s[A-Z][A-Za-z.’'-]{1,20}){0,2}?)`
  // "Memphis , TN": a page's markup can leave a space before the comma.
  const end = String.raw`\s*,?\s+([A-Z]{2})\b\.?(?:,?\s+(\d{5})(?:-\d{4})?\b)?`
  // The street's own word ends it ("12 Oak Street Rivertown NY 11000").
  const typed = text.match(new RegExp(`${number}[A-Za-z0-9][A-Za-z0-9 .’'-]{0,36}?\\b${STREET_END}\\b\\.?),?\\s+${town}${end}`))
  // Or a comma does ("200 Broadway, Lawrence, NY 11559").
  const comma = text.match(new RegExp(`${number}[A-Za-z0-9][A-Za-z0-9 .’'-]{1,40}?),\\s*${town}${end}`))
  // Or neither: one word of street, then the town and ", NY" ("200
  // Broadway Lawrence, NY"). The comma before the state is what makes
  // this an address and not a sentence, so it's asked for here.
  const bare = text.match(new RegExp(`${number}[A-Z][A-Za-z.’'-]{2,24})\\s+${town},\\s*([A-Z]{2})\\b\\.?(?:,?\\s+(\\d{5})(?:-\\d{4})?\\b)?`))
  const first = [typed, comma, bare].filter((m): m is RegExpMatchArray => !!m).sort((x, y) => (x.index ?? 0) - (y.index ?? 0))[0]
  if (!first) return null
  return `${first[1].trim()}, ${first[2].trim()}, ${first[3]}${first[4] ? ` ${first[4]}` : ''}`
}

/** Sites that list places and aren't any one place's own: a web search
 *  for a place's website must never come back with one. */
const NOT_ITS_OWN = /(?:^|\.)(?:facebook|instagram|x|twitter|tiktok|youtube|linkedin|yelp|tripadvisor|google|goo|apple|mapquest|yellowpages|foursquare|doordash|ubereats|grubhub|seamless|opentable|wikipedia|totallyjewishtravel|mikvah|godaven|shulspace|ou|chabad|nextdoor|bbb|zoominfo|manta)\.(?:com|org|net|gl)$/i

/** A web address in what a search answered that could be a place's own
 *  site: the first that isn't a directory, a map or a social page. The
 *  answer is usually the address alone, and now and then a sentence with
 *  a Google Maps link before it (seen Dec 24), so every address in it is
 *  looked at. Null for none. */
export function ownSiteFrom(answer: string): string | null {
  for (const m of answer.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    try {
      const u = new URL(m[0].replace(/[.,;]+$/, ''))
      if (NOT_ITS_OWN.test(u.hostname)) continue
      u.search = ''
      u.hash = ''
      return u.toString()
    } catch {
      /* not an address */
    }
  }
  return null
}
