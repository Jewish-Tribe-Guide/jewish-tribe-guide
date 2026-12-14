import type { DirectoryResource } from '@/types'
import { holdsListings, type CategoryConfig } from './categories'

// ── All places (board site-alive-dec14, F; the user, Dec 14: "yes we'd
// want a new page I agree") ───────────────────────────────────────────────
// Every place a visitor can open, A to Z, under letter headings: what the
// home's "places" number opens. The number counts the same list
// (`placesShown`), so a visitor who taps 159 finds 159 here. A place on a
// page the admin has hidden isn't one a visitor can open, so it is in
// neither.

/** The places a visitor can open: on a page of places that shows. */
export function placesShown<L extends Pick<DirectoryResource, 'category'>>(
  listings: readonly L[],
  categories: readonly Pick<CategoryConfig, 'id' | 'kind'>[],
): L[] {
  const shown = new Set(categories.filter(holdsListings).map((c) => c.id))
  return listings.filter((l) => shown.has(l.category))
}

export type PlaceLetter = { letter: string; places: DirectoryResource[] }

const sameLetters = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()

/** Its heading: the name's first letter, or # for a name that starts with
 *  anything else (a number). */
export function letterOf(name: string): string {
  const first = sameLetters(name.trim()).charAt(0).toUpperCase()
  return first >= 'A' && first <= 'Z' ? first : '#'
}

/** Whether a name has the words typed, wherever they are in it. */
export function nameMatches(name: string, typed: string): boolean {
  const words = sameLetters(typed).split(/\s+/).filter(Boolean)
  const n = sameLetters(name)
  return words.every((w) => n.includes(w))
}

/** The places, A to Z under their letters, # last; only those whose name
 *  has what's typed, when something is. */
export function placesByLetter(places: readonly DirectoryResource[], typed = ''): PlaceLetter[] {
  const sorted = places
    .filter((p) => nameMatches(p.name, typed))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }))
  const groups = new Map<string, DirectoryResource[]>()
  for (const p of sorted) {
    const l = letterOf(p.name)
    groups.set(l, [...(groups.get(l) ?? []), p])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, list]) => ({ letter, places: list }))
}

/** A row's second line: its page, and its street ("Food · 1500 Walnut St"). */
export function placeLine(place: Pick<DirectoryResource, 'address'>, categoryLabel: string): string {
  const street = (place.address ?? '').split(',')[0].trim()
  return street ? `${categoryLabel} · ${street}` : categoryLabel
}
