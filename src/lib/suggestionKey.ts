// A watch's suggestion as a fingerprint, so the same reading filed twice
// (or a listing that still says the same) is known again. Server-only: it
// hashes with node:crypto, and it lives apart from listingPageWatch.ts,
// which the admin's Add screen imports, so the browser never gets Node's
// crypto polyfill (its `Function(...)` was Sentry's CSP eval report, Dec 2;
// nodeBuiltinsOutOfBrowser.test.ts).

import { createHash } from 'node:crypto'

/** A value with every `id` and `postedAt` taken out and lists put in one
 *  order, so the same times read twice (new ids, another order) are the
 *  same suggestion. An empty list is no list: a shul with no schedules. */
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? v.map(canonical).map((x) => JSON.stringify(x)).sort() : null
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([k, x]) => k !== 'id' && k !== 'postedAt' && x !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canonical(x)]),
    )
  }
  return v ?? null
}

/** A suggestion's fingerprint: the fields it sets, as they'd be. */
export function suggestionKey(details: Record<string, unknown>, keys: readonly string[]): string {
  return createHash('sha256')
    .update(JSON.stringify(keys.map((k) => [k, canonical(details[k])])))
    .digest('hex')
}

/** Whether this watch filed these fields as they'd be before, whatever
 *  became of it: a rejected suggestion isn't made again until the page
 *  says something else. */
export function filedBefore(earlier: readonly { payload: unknown }[], details: Record<string, unknown>, keys: readonly string[]): boolean {
  const key = suggestionKey(details, keys)
  return earlier.some((s) => {
    const d = (s.payload as { details?: Record<string, unknown> } | null)?.details
    return !!d && suggestionKey(d, keys) === key
  })
}
