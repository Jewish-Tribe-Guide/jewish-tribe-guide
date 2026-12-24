import { fetchHome } from '@/lib/hoursJobRun'
import { readEruvPage } from '@/lib/eruvReader'
import { eruvPages, hoursLinks } from '@/lib/hoursPages'
import { readLineFile } from '@/lib/eruvLines'
import type { EruvLineFile } from '@/lib/eruvLine'
import { pageText } from '@/lib/eruv'
import { pageContacts } from '@/lib/contactRead'
import { formatPhone } from '@/lib/validation'
import { alertsLinks } from '@/lib/eruvWebsite'
import type { StatusWrite } from '@/lib/eruvStore'

// ── Reading a place's status page and map before it's in the guide ─────────
// (tracker 110, boards H3 and H6, Dec 1). A visitor's suggestion or an
// admin's Add gives links, or only a website. The queue card and Add read
// them now, so the admin sees the status and the map as the guide would
// show them before saying yes, and what wasn't given is looked for on the
// website: its status page (the pages eruvFind reads), a Google My Maps
// link or a map file, its phone and its alerts link.
//
// Nothing here is saved. What it finds is offered; a person adds it.

export type StatusSeen = { url: string; status: 'up' | 'down' | null; words: string | null } | { url: string; error: string }
export type MapSeen = { url: string; file: EruvLineFile } | { url: string; error: string }

/** What a website gives, each null where it gives none. */
export type SiteFound = { status: string | null; map: string | null; phone: string | null; alerts: string | null }

export type SiteReach = {
  fetchHome?: (url: string) => Promise<{ url: string; body: string } | { error: string }>
  /** Draws a page in a browser, as the watches do (renderPage.ts), for a
   *  site that turns a plain request away or builds its page late. */
  render?: (url: string) => Promise<{ url: string; body: string } | null>
  readPage?: (url: string, now: Date) => Promise<StatusWrite>
  readMap?: (url: string) => Promise<{ ok: true; file: EruvLineFile } | { ok: false; error: string }>
}

/** A Google My Maps link (viewer, edit, embed or KML export) or a map
 *  file's address, as written on a page. */
const MY_MAPS = /https?:\/\/(?:www\.)?google\.[a-z.]+\/maps\/d\/(?:u\/\d+\/)?(?:viewer|edit|embed|kml)\?[^"'\s<>]*?mid=[\w-]+[^"'\s<>]*/gi
const MAP_FILE = /https?:\/\/[^"'\s<>]+?\.(?:kml|geojson)(?:\?[^"'\s<>]*)?(?=["'\s<>])/gi
/** A page whose link or address says it shows the map. */
const MAP_WORDS = [[/\b(maps?|boundar(y|ies)|borders?)\b/, 1]] as const

/** The first map on a page: a My Maps link before a file, in page order. */
export function mapLinkOn(html: string): string | null {
  const unescaped = html.replace(/&amp;/g, '&')
  return unescaped.match(MY_MAPS)?.[0] ?? unescaped.match(MAP_FILE)?.[0] ?? null
}

/** Where to look for a map past the home page: its links about the map. */
function mapPages(homeUrl: string, html: string): string[] {
  return hoursLinks(html, homeUrl, MAP_WORDS)
    .map((l) => l.url)
    .slice(0, 3)
}

/** Its website, read once: a status page that says up or down, a map, a
 *  phone (only when it gives one) and an alerts link (only when it gives
 *  one). `error` when the website wouldn't open. */
export async function findOnWebsite(website: string, reach: SiteReach = {}, now = new Date()): Promise<SiteFound | { error: string }> {
  const plain = reach.fetchHome ?? fetchHome
  // A site that turns a plain request away is drawn in a browser, where
  // one is given (a shul's site on ShulCloud answers 406; Dec 23).
  const get = async (url: string) => {
    const page = await plain(url)
    if (!('error' in page) || !reach.render) return page
    return (await reach.render(url).catch(() => null)) ?? page
  }
  const home = await get(website)
  if ('error' in home) return home

  const statusPages = eruvPages(home.url, home.body)
  const reads = await Promise.all(statusPages.map((p) => (reach.readPage ?? readEruvPage)(p.url, now).catch(() => null)))
  const status = statusPages.find((_, i) => {
    const r = reads[i]
    return !!r?.ok && (r.status === 'up' || r.status === 'down')
  })

  let map = mapLinkOn(home.body)
  if (!map) {
    for (const url of mapPages(home.url, home.body)) {
      const page = await get(url).catch(() => null)
      map = page && !('error' in page) ? mapLinkOn(page.body) : null
      if (map) break
    }
  }

  const phones = pageContacts(pageText(home.body), home.body).phones
  const alerts = alertsLinks(home.body, home.url)
  return {
    status: status?.url ?? null,
    map,
    phone: phones.length === 1 ? formatPhone(phones[0]) : null,
    alerts: alerts.length === 1 ? alerts[0] : null,
  }
}

/** A status page read as the eruv watch reads it. */
export async function seeStatus(url: string, reach: SiteReach = {}, now = new Date()): Promise<StatusSeen> {
  const r = await (reach.readPage ?? readEruvPage)(url, now).catch((err: unknown) => ({ ok: false as const, error: err instanceof Error ? err.message : String(err) }))
  if (!r.ok) return { url, error: r.error }
  return { url, status: r.status === 'up' || r.status === 'down' ? r.status : null, words: r.words }
}

/** A map read as the map watch reads it. */
export async function seeMap(url: string, reach: SiteReach = {}): Promise<MapSeen> {
  const r = await (reach.readMap ?? readLineFile)(url)
  if (!r.ok) return { url, error: r.error }
  if (r.file.lines.length === 0) return { url, error: 'It has no lines on it' }
  return { url, file: r.file }
}

/** What a card or Add asks for: the links given, and a website to look on
 *  for what wasn't given (`find`). */
export type PreviewAsk = { status?: string; maps?: string[]; website?: string; find?: ('status' | 'map' | 'phone' | 'alerts')[] }

export type Preview = {
  status: StatusSeen | null
  maps: MapSeen[]
  /** What its website gave for what was looked for there; `error` when it
   *  wouldn't open. */
  site: (Partial<SiteFound> & { url: string }) | { url: string; error: string } | null
}

/** Reads what was given, looks on the website for what wasn't, and reads
 *  what it finds there too. */
export async function previewEruv(ask: PreviewAsk, reach: SiteReach = {}, now = new Date()): Promise<Preview> {
  const find = ask.find ?? []
  const site = ask.website && find.length > 0 ? await findOnWebsite(ask.website, reach, now) : null
  const found = site && !('error' in site) ? site : null
  const statusUrl = ask.status ?? (find.includes('status') ? found?.status : null)
  const mapUrls = [...(ask.maps ?? []), ...(find.includes('map') && found?.map ? [found.map] : [])]
  const [status, maps] = await Promise.all([statusUrl ? seeStatus(statusUrl, reach, now) : null, Promise.all(mapUrls.map((u) => seeMap(u, reach)))])
  return {
    status,
    maps,
    site: !ask.website || !site ? null : 'error' in site ? { url: ask.website, error: site.error } : { url: ask.website, ...Object.fromEntries(find.map((k) => [k, site[k]])) },
  }
}
