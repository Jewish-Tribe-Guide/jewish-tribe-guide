// ── A movement's own list of its shuls (Dec 23) ─────────────────────────────
// A shul's site often doesn't state its movement, and its name and links
// don't either: 13 of 51 judged shuls stayed silent after those rules. The
// user, Dec 23: "I'd love to remove the silence if possible", and of this
// list, "I think so". A movement's own directory says it for them.
//
// One list is read, the Orthodox Union's Synagogue Finder
// (ou.org/synagogue-finder), by the public, keyless request its own page
// makes, a state at a time. The Reform and Conservative directories answer
// with a bot check, which we don't go around.
//
// A shul is matched by its website's address only. By name, three of seven
// matches in the trial were another town's shul of the same name
// (Harrisburg's Kesher Israel for Philadelphia's); by website, 13 of 13
// were the shul. A name with its town is left for a person.
//
// Only a shul's name, street, town, state and website are kept: never the
// people the list names.

export type ListedShul = { name: string; street: string; city: string; state: string; website: string }

/** What a shul's place on a movement's list says of it. */
export type OnAList = { movement: string; list: string; as: string }

export const OU_LIST = 'the Orthodox Union’s synagogue list'

/** A website's host, without "www.". */
export const hostOf = (url: string) => url.trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').split(/[/?#:]/)[0].toLowerCase()

/** Hosts many places share: an address on one doesn't tell shuls apart. */
export const SHARED_HOST = /(?:^|\.)(?:facebook\.com|instagram\.com|google\.com|chabad\.org|shulcloud\.com|wixsite\.com|wix\.com|weebly\.com|wordpress\.com|squarespace\.com|godaddysites\.com|linktr\.ee|ou\.org|youngisrael\.org)$/i

/** The OU's rows, kept to its active synagogues and the five things we
 *  take of each. */
export function ouShulsOf(rows: readonly unknown[]): ListedShul[] {
  return rows.flatMap((row): ListedShul[] => {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
    const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    if (r.type !== 'synagogue' || r.is_active === false || !text(r.name)) return []
    return [{ name: text(r.name), street: text(r.Street), city: text(r.City), state: text(r.State), website: text(r.website) }]
  })
}

/** A state's synagogues on the OU's list. Throws when the list can't be
 *  read: the caller leaves the field as it was. */
export async function fetchOuShuls(state: string, { fetchImpl = fetch, pause = 500 }: { fetchImpl?: typeof fetch; pause?: number } = {}): Promise<ListedShul[]> {
  const out: ListedShul[] = []
  for (let page = 1; page <= 40; page++) {
    const res = await fetchImpl(`https://schools-api.ouapis.org/public/community-resource?page=${page}&limit=100&order=id&direction=asc&name=&state=${encodeURIComponent(state)}&city=&type=&zip=0`, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new Error(`the OU’s list answered ${res.status}`)
    const rows = ((await res.json()) as { results?: unknown[] }).results ?? []
    out.push(...ouShulsOf(rows))
    if (rows.length < 100) break
    if (pause) await new Promise((r) => setTimeout(r, pause))
  }
  return out
}

/** The listed shul at this website, or null: the same host, and a host of
 *  the shul's own. Two listed shuls at one host (a shul and its youth
 *  minyan) are both the place, so the first stands. */
export function listedAt(website: string | null | undefined, list: readonly ListedShul[]): ListedShul | null {
  const host = website ? hostOf(website) : ''
  if (!host || !host.includes('.') || SHARED_HOST.test(host)) return null
  return list.find((l) => l.website && hostOf(l.website) === host) ?? null
}

/** The state in a US address ("…, Philadelphia, PA 19103"), or ''. */
export function stateOf(address: string): string {
  return address.match(/\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/)?.[1] ?? ''
}

/** A shul's place on the OU's list, as the denomination reader takes it. */
export function onOuList(website: string | null | undefined, list: readonly ListedShul[]): OnAList | null {
  const hit = listedAt(website, list)
  return hit ? { movement: 'orthodox', list: OU_LIST, as: [hit.name, hit.city].filter(Boolean).join(', ') } : null
}
