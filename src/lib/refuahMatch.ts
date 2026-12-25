import { haversineMiles, milesText } from './geo'
import { refuahHospitalId } from './refuahWatch'
import { REFUAH_MATCH_CREATOR, type Watch } from './watches'
import type { DirectoryResource } from '@/types'

export { REFUAH_MATCH_CREATOR }

// ── Hospitals matched to Refuah on their own (the user, Oct 21) ─────────────
// Until now each hospital's Refuah page was found and added by hand. Now
// the daily run (refuahMatchRun.ts) asks Refuah for the hospitals near each
// of the guide's, and gives each one the nearest as its watch,
// when it's near enough to be the same building. Matched by map position,
// not by name: searching Refuah for "Pennsylvania Hospital" puts HUP first.
// Checked on Philly's seven, Oct 21: each one's own record was the nearest,
// 10 to 115 m away, and the next nearest at least 128 m.
//
// A hospital an admin gave a Refuah page of their own is left alone, and
// the run's own watch on it goes. Two of the guide's hospitals can't share
// one Refuah record: the nearer one has it.
//
// Pure: no network, no database.

/** Near enough to be the same hospital. A campus's own buildings are a few
 *  hundred metres apart, and two hospitals side by side (CHOP and HUP)
 *  about 130 m, which is why the nearest one is taken, not every one this
 *  near. */
export const MATCH_MILES = 0.2

/** One of Refuah's hospitals, as its list gives it. */
export type RefuahListed = { _id: string; name: string; formattedAddress?: string; latitude: number; longitude: number }

/** The field a page keeps a hospital's own page on Refuah in, or null:
 *  the link field one of its hospitals already has a Refuah page in, else
 *  the page's one link field shown as a line in the listing (the shape
 *  made for it, Oct 6: `linkInDetails`). Known by what it holds and how
 *  it's shown, never by what it's called. Until Dec 25 a hospital
 *  suggested from Refuah had its Refuah page only in the card's note, and
 *  the field stood empty (the user: "it didn't put in the refuah link"). */
export function refuahLinkField(
  fields: readonly { key: string; type: string; linkInDetails?: boolean }[],
  hospitals: readonly object[],
  isRefuahPage: (url: string) => boolean,
): string | null {
  const links = fields.filter((f) => f.type === 'url')
  // A listing as read holds its fields beside its name; a row as stored, under `details`.
  const valueOf = (h: object, key: string) => (h as Record<string, unknown>)[key] ?? ((h as { details?: Record<string, unknown> | null }).details ?? {})[key]
  const used = links.find((f) => hospitals.some((h) => {
    const v = valueOf(h, f.key)
    return typeof v === 'string' && isRefuahPage(v.split('?')[0])
  }))
  if (used) return used.key
  const lines = links.filter((f) => f.linkInDetails)
  return lines.length === 1 ? lines[0].key : null
}

export function refuahPageUrl(id: string): string {
  return `https://refuah.com/hospitals/${id}`
}

/** What the run made of one of the guide's hospitals. */
export type RefuahMatch =
  | { state: 'matched'; refuah: RefuahListed; miles: number }
  /** The nearest is too far to be this one. */
  | { state: 'too_far'; nearest: RefuahListed; miles: number }
  /** Its nearest is nearer another of the guide's hospitals. */
  | { state: 'taken'; refuah: RefuahListed; by: string }
  /** Near enough, and under a name that shares nothing with this one's:
   *  the hospital next door. For a person to say. */
  | { state: 'other_name'; refuah: RefuahListed; miles: number }
  | { state: 'no_position' }
  | { state: 'not_listed' }

export type WantedRefuahWatch = { url: string; resourceId: string; label: string }

export function refuahWatchLabel(name: string): string {
  return `${name} on Refuah`
}

function nearest(at: { lat: number; lng: number }, list: readonly RefuahListed[]): { refuah: RefuahListed; miles: number } | null {
  let best: { refuah: RefuahListed; miles: number } | null = null
  for (const r of list) {
    if (!Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) continue
    const miles = haversineMiles(at, { lat: r.latitude, lng: r.longitude })
    if (!best || miles < best.miles) best = { refuah: r, miles }
  }
  return best
}

/** Words in a hospital's name that say nothing of which one it is. */
const GENERIC = new Set(['hospital', 'hospitals', 'medical', 'medicine', 'center', 'centre', 'health', 'healthcare', 'the', 'of', 'at', 'and', 'for', 'system', 'campus', 'main', 'building', 'emergency', 'room', 'st', 'saint', 'university', 'institute', 'clinic', 'care', 'dba', 'inc'])
const wordsOf = (name: string) => name.toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
const initials = (name: string, skip: boolean) => wordsOf(name).filter((w) => !skip || !['of', 'the', 'at', 'and', 'for'].includes(w)).map((w) => w[0]).join('')

/** Whether the guide's name for a hospital and Refuah's are one hospital's:
 *  they share a word that says which it is ("Sinai", "Rush", "Cook
 *  County"), or one is the other's initials ("CHOP", "HUP"). A word of
 *  Refuah's address is the town, and says nothing: Kaiser Permanente Los
 *  Angeles and Children's Hospital Los Angeles share only that.
 *
 *  Position alone matched Philly's seven (Oct 21), where every neighbour
 *  is on Refuah too. On 24 hospitals of Baltimore, Chicago and Los
 *  Angeles (Dec 23) it gave Hollywood Presbyterian the children's
 *  hospital across the street, and UChicago Medicine the children's
 *  hospital on its campus: 2 wrong of 10 matched. */
export function sameHospitalName(guide: string, refuah: Pick<RefuahListed, 'name' | 'formattedAddress'>): boolean {
  const town = new Set(wordsOf(refuah.formattedAddress ?? ''))
  const tells = (name: string) => wordsOf(name).filter((w) => w.length > 1 && !GENERIC.has(w) && !town.has(w))
  const theirs = new Set(tells(refuah.name))
  if (tells(guide).some((w) => theirs.has(w))) return true
  const short = (a: string, b: string) => wordsOf(a).some((w) => w.length >= 3 && (w === initials(b, false) || w === initials(b, true)))
  return short(guide, refuah.name) || short(refuah.name, guide)
}

/** Each hospital's match, by its id. */
export function matchRefuah(hospitals: readonly Pick<DirectoryResource, 'id' | 'name' | 'geo'>[], list: readonly RefuahListed[]): Map<string, RefuahMatch> {
  const out = new Map<string, RefuahMatch>()
  const claims = new Map<string, { id: string; miles: number }>()
  for (const h of hospitals) {
    if (!h.geo || !Number.isFinite(h.geo.lat) || !Number.isFinite(h.geo.lng)) {
      out.set(h.id, { state: 'no_position' })
      continue
    }
    const near = nearest(h.geo, list)
    if (!near) out.set(h.id, { state: 'not_listed' })
    else if (near.miles > MATCH_MILES) out.set(h.id, { state: 'too_far', nearest: near.refuah, miles: near.miles })
    else if (!sameHospitalName(h.name, near.refuah)) out.set(h.id, { state: 'other_name', ...near })
    else {
      out.set(h.id, { state: 'matched', ...near })
      const claim = claims.get(near.refuah._id)
      if (!claim || near.miles < claim.miles) claims.set(near.refuah._id, { id: h.id, miles: near.miles })
    }
  }
  for (const [id, m] of out) {
    if (m.state !== 'matched') continue
    const by = claims.get(m.refuah._id)!.id
    if (by !== id) out.set(id, { state: 'taken', refuah: m.refuah, by })
  }
  return out
}

// ── Hospitals suggested from Refuah's own list (Dec 23) ─────────────────────
// Until now a hospital was typed into the guide and then found on Refuah.
// The user, Dec 23: "why it isn't that we go to refuah and essentially put
// what it has onto our website and we find hospitals from that", and of the
// old way round: "doing something one way just because that's how it was
// when it doesn't make sense to do that anymore". So Refuah is asked which
// hospitals near the community it has, and each one the guide lacks is
// suggested to the admin with what Refuah has for it.

/** How far from a community's centre a hospital is still its to list.
 *  Refuah answers with its 25 nearest, which in a place it barely covers
 *  reach into the next city. */
export const SUGGEST_MILES = 30

/** A hospital of Refuah's to suggest: how far from the centre, and the
 *  guide's hospital right beside it under another name, if there is one
 *  (for the admin to say whether it is the same). */
export type RefuahSuggestion = RefuahListed & { miles: number; beside: string | null }

const looseName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Refuah's hospitals near a community that the guide doesn't have:
 *  within SUGGEST_MILES of its centre, not the record of a hospital in the
 *  guide (matched by matchRefuah, or given a Refuah page by hand:
 *  `watched`, Refuah's ids), and not suggested before (`asked`, their
 *  names, whatever the admin said to them). Nearest first. */
export function refuahToSuggest(
  list: readonly RefuahListed[],
  hospitals: readonly Pick<DirectoryResource, 'id' | 'name' | 'geo'>[],
  centre: { lat: number; lng: number },
  { watched = new Set<string>(), asked = [] }: { watched?: ReadonlySet<string>; asked?: readonly string[] } = {},
): RefuahSuggestion[] {
  const matches = [...matchRefuah(hospitals, list).values()]
  const have = new Set(matches.flatMap((m) => (m.state === 'matched' ? [m.refuah._id] : [])))
  const before = new Set(asked.map(looseName))
  // A hospital of the guide's with this name is that hospital, wherever
  // its pin is: one added by hand with its pin on another building.
  const named = new Set(hospitals.map((h) => looseName(h.name)))
  const out: RefuahSuggestion[] = []
  for (const r of list) {
    if (!Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) continue
    if (have.has(r._id) || watched.has(r._id) || before.has(looseName(r.name)) || named.has(looseName(r.name))) continue
    const miles = haversineMiles(centre, { lat: r.latitude, lng: r.longitude })
    if (miles > SUGGEST_MILES) continue
    const beside = hospitals.find((h) => h.geo && haversineMiles(h.geo, { lat: r.latitude, lng: r.longitude }) <= MATCH_MILES)?.name ?? null
    out.push({ ...r, miles, beside })
  }
  return out.sort((a, b) => a.miles - b.miles)
}

/** The watches the run wants: one per matched hospital that has no Refuah
 *  page an admin gave it, and wasn't said not to be on Refuah. */
export function wantedRefuahWatches(
  hospitals: readonly Pick<DirectoryResource, 'id' | 'name' | 'geo'>[],
  matches: ReadonlyMap<string, RefuahMatch>,
  existing: readonly Pick<Watch, 'url' | 'resourceId' | 'createdBy'>[],
): WantedRefuahWatch[] {
  // An admin's own page for it, or their "Not on Refuah".
  const byHand = new Set(
    existing.filter((w) => w.resourceId && ((w.createdBy !== REFUAH_MATCH_CREATOR && refuahHospitalId(w.url)) || isNotOnRefuah(w))).map((w) => w.resourceId),
  )
  const out: WantedRefuahWatch[] = []
  for (const h of hospitals) {
    const m = matches.get(h.id)
    if (m?.state !== 'matched' || byHand.has(h.id)) continue
    out.push({ url: refuahPageUrl(m.refuah._id), resourceId: h.id, label: refuahWatchLabel(h.name) })
  }
  return out
}

/** What to add and remove: a wanted page nobody watches yet is added, and
 *  the run's own watches it no longer wants go. A page an admin watches is
 *  never added again, whichever listing it's on. */
export function refuahWatchChanges(
  wanted: readonly WantedRefuahWatch[],
  existing: readonly Pick<Watch, 'id' | 'url' | 'resourceId' | 'createdBy'>[],
): { add: WantedRefuahWatch[]; remove: string[] } {
  const watched = new Set(existing.map((w) => w.url))
  const want = new Set(wanted.map((w) => `${w.resourceId} ${w.url}`))
  return {
    add: wanted.filter((w) => !watched.has(w.url)),
    remove: existing.filter((w) => w.createdBy === REFUAH_MATCH_CREATOR && !want.has(`${w.resourceId} ${w.url}`)).map((w) => w.id),
  }
}

/** "800 Spruce St", from Refuah's "800 Spruce St, Philadelphia, PA 19107, USA". */
export function streetOf(address: string | undefined): string | null {
  return address?.split(',')[0].trim() || null
}

function apart(miles: number): string {
  return miles < 0.05 ? 'same spot on the map' : `${milesText(miles)} apart on the map`
}

function named(r: RefuahListed): string {
  const street = streetOf(r.formattedAddress)
  return `Refuah’s ${r.name}${street ? `, ${street}` : ''}`
}

/** Where a hospital's Refuah page came from, as its line on the Hospitals
 *  page says it. */
export function matchLine(match: RefuahMatch | undefined, names: ReadonlyMap<string, string> = new Map()): string {
  switch (match?.state) {
    case 'matched':
      return `Matched to ${named(match.refuah)} · ${apart(match.miles)}`
    case 'too_far':
      return `Not found on Refuah. The nearest hospital on Refuah is ${milesText(match.miles)} away, too far to be this one.`
    case 'taken':
      return `Not found on Refuah. The nearest one, ${match.refuah.name}, is matched to ${names.get(match.by) ?? 'another hospital in the guide'}, which is nearer it.`
    case 'other_name':
      return `Not matched. ${named(match.refuah)} is ${milesText(match.miles)} away under another name: give its Refuah page by hand if it is this hospital.`
    case 'no_position':
      return 'Not on the map, so it can’t be matched to Refuah.'
    default:
      return 'Refuah has no hospitals listed.'
  }
}

/** The line for a hospital whose Refuah page an admin gave: which
 *  hospital it is on Refuah, and how far from the listing. */
export function givenLine(record: RefuahListed | null, geo: { lat: number; lng: number } | null | undefined): string {
  if (!record) return 'Its Refuah page was given by hand.'
  const far = geo ? ` · ${apart(haversineMiles(geo, { lat: record.latitude, lng: record.longitude }))}` : ''
  return `Given by hand: ${named(record)}${far}`
}

/** Refuah's hospitals nearest a listing, nearest first, for "Choose a
 *  different Refuah hospital". */
export function nearestRefuah(geo: { lat: number; lng: number } | null | undefined, list: readonly RefuahListed[], n = 4): (RefuahListed & { miles: number })[] {
  if (!geo) return []
  return list
    .map((r) => ({ ...r, miles: haversineMiles(geo, { lat: r.latitude, lng: r.longitude }) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, n)
}

/** "Not on Refuah", said of one hospital: kept as a watch that never runs
 *  (it's never on), so the run doesn't match it again, and "Turn back on"
 *  takes it away. Its address isn't a Refuah hospital page. */
export const REFUAH_NOT_LISTED_CREATOR = 'not on Refuah'

export function notOnRefuahUrl(resourceId: string): string {
  return `https://refuah.com/hospitals?not-on-refuah=${resourceId}`
}

/** The `created_by` of a hospital's Refuah page an admin stopped reading
 *  (Hospitals' Reads, its ×). Kept, not read, so the daily match leaves
 *  the hospital be (an admin's own page, to wantedRefuahWatches). */
export const REFUAH_STOPPED_CREATOR = 'Refuah (stopped)'

export function isStoppedRefuah(w: Pick<Watch, 'createdBy'>): boolean {
  return w.createdBy === REFUAH_STOPPED_CREATOR
}

export function isNotOnRefuah(w: Pick<Watch, 'createdBy'>): boolean {
  return w.createdBy === REFUAH_NOT_LISTED_CREATOR
}
