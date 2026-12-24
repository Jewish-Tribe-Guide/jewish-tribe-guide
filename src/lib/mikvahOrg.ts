// ── mikvah.org, the list mikvahs are found from (Dec 22) ────────────────────
// The user, Dec 22: "should be a good source for finding mikvahs". It is to
// mikvahs what a hechsher agency's list is to food: a directory by country
// (521 in the United States), each mikvah with a page of its own giving
// its address, phones, contact, schedule, supervising rabbi, how it is
// built, email, website and handicap access. Its robots.txt allows these
// pages.
//
// Both pages are read by code, not the AI: the directory is a list of
// cards and a mikvah's page a row per fact, each with its label, and the
// page carries the same facts as structured data. So a reading is the same
// every time, and a fact is there or it isn't.

import { choosePlace, sameName, sameSpot, sameStreet, streetNumber, streetOf, type Accept, type Choice, type GooglePlace } from './placeMatch'

export const MIKVAH_ORG = 'https://mikvah.org'

export type MikvahOrgCard = { id: string; name: string; address: string; url: string }

const words = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;|&rsquo;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

/** Every mikvah a directory page lists: one card each. */
export function mikvahOrgCards(html: string): MikvahOrgCard[] {
  const out: MikvahOrgCard[] = []
  for (const m of html.matchAll(/<a\s+href="(\/mikvaos\/(\d+)\/[^"]+)"\s+class="dir-card"[^>]*>([\s\S]*?)<\/a>/g)) {
    const name = words(/class="dir-card__name">([\s\S]*?)<\/span>/.exec(m[3])?.[1] ?? '').join(' ')
    const address = words(/class="dir-card__addr">([\s\S]*?)<\/span>/.exec(m[3])?.[1] ?? '').join(', ')
    if (name && !out.some((c) => c.id === m[2])) out.push({ id: m[2], name, address, url: `${MIKVAH_ORG}${m[1]}` })
  }
  return out
}

export type MikvahOrgPage = {
  url: string
  name: string
  /** The street line as the page gives it ("11000 Rennard St, Unit 26"). */
  street: string
  /** A cross street or way in the page adds in brackets ("Tomlinson Road"). */
  near: string | null
  city: string
  region: string
  postalCode: string
  country: string
  /** The whole address on one line, as a listing would hold it. */
  address: string
  phones: string[]
  contact: string | null
  /** In the page's own words: "By Appointment", "Open nightly…". */
  schedule: string | null
  /** The shul it belongs to, when the page names one. */
  shul: string | null
  supervision: string | null
  /** How it is built ("Bor al gabai bor"). */
  type: string | null
  email: string | null
  website: string | null
  handicapAccess: string | null
  lat: number | null
  lng: number | null
}

/** One row's words, by its label; its first link too. */
function row(html: string, label: string): { lines: string[]; link: string | null } | null {
  const at = new RegExp(`class="mikvah-info-row__label">\\s*${label}\\s*</p>\\s*<p class="mikvah-info-row__value">([\\s\\S]*?)</p>`, 'i').exec(html)
  if (!at) return null
  const lines = words(at[1])
  return lines.length ? { lines, link: /href="(https?:[^"]+)"/.exec(at[1])?.[1] ?? null } : null
}
const one = (html: string, label: string) => row(html, label)?.lines.join(' ') ?? null

/** A mikvah's own page. Null when it isn't one (no name or no address). */
export function parseMikvahOrgPage(html: string, url: string): MikvahOrgPage | null {
  let data: Record<string, unknown> = {}
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]) as Record<string, unknown>
      if (d['@type'] === 'LocalBusiness') data = d
    } catch {
      // Not this block.
    }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const a = (data.address ?? {}) as Record<string, unknown>
  const geo = (data.geo ?? {}) as Record<string, unknown>
  const shown = row(html, 'Address')?.lines ?? []
  const name = str(data.name) || words(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '').join(' ')
  const street = str(a.streetAddress) || shown[0] || ''
  if (!name || !street) return null
  const near = shown.find((l) => /^\(.*\)$/.test(l))?.slice(1, -1).trim() ?? null
  const city = str(a.addressLocality)
  const region = str(a.addressRegion)
  const postalCode = str(a.postalCode)
  const phones = (row(html, 'Phone')?.lines ?? [str(data.telephone)]).flatMap((l) => l.match(/\+?\d[\d\s().-]{6,}\d/g) ?? []).map((p) => p.trim())
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? v : null)
  return {
    url,
    name,
    street,
    near,
    city,
    region,
    postalCode,
    country: str(a.addressCountry),
    address: [street, city, [region, postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    phones: [...new Set(phones)],
    contact: one(html, 'Contact'),
    schedule: one(html, 'Schedule'),
    shul: one(html, 'Shul'),
    supervision: one(html, 'Supervision'),
    type: one(html, 'Type'),
    email: str(data.email) || one(html, 'Email') || null,
    website: row(html, 'Website')?.link || (Array.isArray(data.sameAs) ? str(data.sameAs[0]) : '') || null,
    handicapAccess: one(html, 'Handicap Access'),
    lat: num(geo.latitude),
    lng: num(geo.longitude),
  }
}

// ── The mikvah on Google ────────────────────────────────────────────────────
// Many mikvahs are in a shul's building, and Google has the shul at that
// address and no place for the mikvah. So a place is taken only when its
// own name says mikvah; otherwise the mikvah is listed from mikvah.org's
// own address, with no Google place (the user, Dec 22: a place is where it
// is, not what its organisation calls it).

const SAYS_MIKVAH = /mikva|mikve|mikvo|ritual bath|מקוה|מקווה/i
export const mikvahPlace: Accept = (_line, g) => (SAYS_MIKVAH.test(g.name) ? null : `at its address Google has ${g.name}, with no place for the mikvah itself`)

/** A mikvah's name without the words every mikvah's has, so "Mikvah Mei
 *  Shalva" is matched on Mei Shalva. */
export const mikvahNameWords = (name: string) => name.replace(/\b(?:mikvah?s?|mikveh|mikvaos|mikvaot|mikvas|community|ritual bath)\b/gi, ' ').replace(/\s+/g, ' ').trim()

export type MikvahChoice = Choice & {
  /** What Google has at the mikvah's address when it has no place for the
   *  mikvah: the building it is in, usually its shul. */
  building: GooglePlace | null
}

/** Google's place for a mikvah.org mikvah, or why none is taken. */
export function chooseMikvah(page: Pick<MikvahOrgPage, 'name' | 'address' | 'region'>, found: readonly GooglePlace[], inArea: (address: string) => boolean): MikvahChoice {
  const line = { name: mikvahNameWords(page.name) || page.name, address: page.address }
  const c = choosePlace(line, found, { inArea, areaKnown: !!page.region, areaLabel: page.region || 'the area', accept: mikvahPlace })
  if (c.place) return { ...c, building: null }
  // The one mikvah Google has by that name on that street, at another
  // number: a mikvah's name is its own, and lists and Google number a
  // building differently (Miami Valley Mikvah, 605 against 600 Sugar Camp
  // Circle; Mikvah Mayim Chaim, 11000 against 11024 Rennard St; both left
  // for a person, Dec 22). Any number along the street, unlike a food
  // place's few doors: two mikvahs of one name on one street aren't a
  // thing. Only when the list gives a street to compare.
  const street = streetOf(page.address)
  const along = found.filter((g) => SAYS_MIKVAH.test(g.name) && g.status !== 'CLOSED_PERMANENTLY' && inArea(g.address) && !!street && !!streetOf(g.address) && sameStreet(street, streetOf(g.address)) && sameName(line.name, mikvahNameWords(g.name) || g.name))
  if (along.length === 1) return { place: along[0], how: `same name, on the same street (${streetNumber(along[0].address) ?? 'no number'}, the list says ${streetNumber(page.address) ?? 'none'})`, offered: [], building: null }
  const here = found.filter((g) => sameSpot(page.address, g.address) && inArea(g.address) && g.status !== 'CLOSED_PERMANENTLY')
  // Under another name, but the one mikvah Google has at that address.
  const mikvahs = here.filter((g) => SAYS_MIKVAH.test(g.name))
  if (mikvahs.length === 1) return { place: mikvahs[0], how: 'the only mikvah Google has at its address', offered: [], building: null }
  return { ...c, building: mikvahs.length ? null : (here[0] ?? null) }
}
