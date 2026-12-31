import { nameCarries } from './placeDraftGiven'
import { samePlace } from './placeIdentity'
import { sameSpot, sharesName, streetNumber } from './placeMatch'

// ── One place across the sources that found it (docs/design.md, step 4) ────
// A new city's shuls come from a web search, Google and the directories,
// each with its own record of one place. Two steps, the sure one first:
//   1. Records that say the same place (placeIdentity.ts), or give the same
//      street address and one name inside the other ("Congregation Mishkon
//      Tfiloh" and "Mishkon Tfiloh").
//   2. A record with no street, only a point on the map (Chabad's
//      directory), joins the nearest place within about 150 yards that
//      shares a word of its name.
// Until Dec 31 nearness joined any two, and the first in reach won: two
// Portland shuls a door apart, each with its own street address, were one.
// Pure.

export type FoundRecord = { name: string; address: string; lat: number | null; lng: number | null; website?: string; placeId?: string }

/** About 150 yards, in miles. */
export const NEARBY = 0.09

export function milesBetween(a: Pick<FoundRecord, 'lat' | 'lng'>, b: Pick<FoundRecord, 'lat' | 'lng'>): number | null {
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return null
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

function sameRecord(a: FoundRecord, b: FoundRecord): boolean {
  if (a.placeId && b.placeId) return a.placeId === b.placeId
  // Miles apart on the map is two places, whatever they're called: the open
  // map's "Temple Beth-El" of Providence was taken for Fall River's.
  const d = milesBetween(a, b)
  if (d !== null && d > 1) return false
  if (samePlace({ name: a.name, address: a.address, website: a.website }, { name: b.name, address: b.address, website: b.website })) return true
  return sameSpot(a.address, b.address) && (nameCarries(a.name, b.name) || nameCarries(b.name, a.name))
}

export function joinFound<T extends FoundRecord>(all: readonly T[]): T[][] {
  const places: T[][] = []
  for (const s of all) {
    const at = places.find((p) => p.some((q) => sameRecord(q, s)))
    if (at) at.push(s)
    else places.push([s])
  }
  const onGoogle = (p: T[]) => p.some((s) => s.placeId)
  for (const p of places.filter((q) => !q.some((s) => streetNumber(s.address)))) {
    let best: T[] | null = null
    let nearest = NEARBY
    for (const q of places) {
      // Two of Google's own places are two places.
      if (q === p || (onGoogle(p) && onGoogle(q))) continue
      for (const a of p) for (const b of q) {
        const d = milesBetween(a, b)
        if (d === null || d > nearest || !sharesName(a.name, b.name)) continue
        nearest = d
        best = q
      }
    }
    if (best) best.push(...p.splice(0))
  }
  return places.filter((p) => p.length)
}
