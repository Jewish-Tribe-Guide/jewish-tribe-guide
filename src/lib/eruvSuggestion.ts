// ── An eruv's three rows (Oct 13) ───────────────────────────────────────────
// Its site, its hotline, its email alerts: what its website's watch reads,
// each in its page's field of that kind (contactKeysOf). "Where it goes" was
// a fourth until Nov 30: it is ordinary text, the listing's like any field. Its own suggestions went on Nov
// 30 (tracker 110): a fix to an eruv is a listing's, in the queue as any.

export type EruvSuggestionField = 'website' | 'hotline' | 'alertsUrl'

export const ERUV_SUGGESTION_FIELDS: { key: EruvSuggestionField; label: string; url?: boolean; long?: boolean }[] = [
  { key: 'website', label: 'Website', url: true },
  { key: 'hotline', label: 'Hotline' },
  { key: 'alertsUrl', label: 'Email alerts', url: true },
]
