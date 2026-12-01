import { formatPhone } from './validation'
import { selectValues, type CategoryField } from './categories'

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

/** What's kept of one of the page's own fields: enough to word its value. */
export type OwnField = Pick<CategoryField, 'key' | 'label' | 'type'> & Partial<Pick<CategoryField, 'options' | 'filterLabel'>>

/** A value of one of the page's own fields, as words: empty when it holds
 *  nothing. */
export function ownWords(f: OwnField, v: unknown): string {
  if (f.type === 'boolean') return v === true ? 'Yes' : ''
  if (f.type === 'select') return selectValues(v).map((x) => f.options?.find((o) => o.value === x)?.label ?? x).join(', ')
  if (Array.isArray(v)) return v.join(', ')
  if (f.type === 'tel') return typeof v === 'string' && v.trim() ? formatPhone(v) : ''
  return typeof v === 'string' ? v.trim() : ''
}
