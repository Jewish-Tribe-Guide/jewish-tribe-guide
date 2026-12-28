// The places a visitor set distances to count from, kept on their own
// device, so Set location can offer them again (boards T1 to T3, Dec 24:
// "Used before", as the address sheets of delivery and maps apps do).
// Never sent anywhere.

export type UsedLocation = { label: string; lat: number; lng: number }

export const USED_MAX = 3
const KEY = 'jpc:used-locations'

/** The list with `next` at its front, once, and no longer than USED_MAX. */
export function withUsed(list: readonly UsedLocation[], next: UsedLocation): UsedLocation[] {
  const label = next.label.trim()
  if (!label) return [...list]
  const same = (a: string) => a.trim().toLowerCase() === label.toLowerCase()
  return [{ ...next, label }, ...list.filter((u) => !same(u.label))].slice(0, USED_MAX)
}

/** A label as a row says it: its first part, and the rest under it
 *  ("12 Made-up St" over "Philadelphia, PA 19100"), the country left off. */
export function usedParts(label: string): { name: string; sub: string } {
  const [name, ...rest] = label.split(',').map((p) => p.trim()).filter(Boolean)
  const sub = rest.filter((p, i) => !(i === rest.length - 1 && /^(USA|United States)$/i.test(p))).join(', ')
  return { name: name ?? label, sub }
}

export function loadUsed(): UsedLocation[] {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(kept)) return []
    return kept.filter((u): u is UsedLocation => !!u && typeof u.label === 'string' && Number.isFinite(u.lat) && Number.isFinite(u.lng)).slice(0, USED_MAX)
  } catch {
    return []
  }
}

export function storeUsed(list: readonly UsedLocation[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, USED_MAX)))
  } catch {
    /* private mode */
  }
}
