import { selectValues, type CategoryConfig } from './categories'
import { secondLineFields } from './cardLines'
import { isMinyanim, TEFILLAH_LABELS, TEFILLAH_ORDER, type Minyan } from './davening'
import { formatHoursSummary, isStructuredHours } from './hours'
import { minyanimForBox } from './minyanimBox'
import { clockMinutes, timeText } from './minyanText'
import type { DirectoryResource } from '@/types'

// ── A place's link preview (job 18, the user, Dec 16) ───────────────────────
// Sent to a WhatsApp group, the preview is often all anyone reads, so it
// carries the answer, not only the name and address: a shul's usual weekday
// times, a place's hours, then what its row shows you to judge it by.
//
// WhatsApp keeps a preview for days, and the page's metadata is cached for
// days too, so nothing here depends on the hour (as shareSummary.ts says for
// questions): usual times, never "next minyan 4:15"; the week's hours,
// never "open now". Keyed by field type, never a category.

const MAX = 200

/** "Shacharis 6:45 AM, 7:30 AM · Mincha 4:15 PM": a shul's usual weekday
 *  minyanim, one entry a tefillah, in davening order. A time kept one half
 *  of the year says which ("1:45 PM (winter)"): the page reads no clock, so
 *  it can't pick the season for the reader. */
export function weekdayTimes(rows: readonly Minyan[]): string | null {
  // Earliest first; a time tied to a zman (no clock time) after the rest.
  const at = (m: Minyan) => (m.anchor ? Infinity : (clockMinutes(m.time) ?? Infinity))
  const weekday = minyanimForBox(rows, 'weekday').sort((a, b) => at(a) - at(b))
  const text = (m: Minyan) => (m.season ? `${timeText(m)} (${m.season})` : timeText(m))
  const parts = TEFILLAH_ORDER.flatMap((t) => {
    const times = [...new Set(weekday.filter((m) => m.tefillah === t).map(text))]
    return times.length ? [`${TEFILLAH_LABELS[t]} ${times.join(', ')}`] : []
  })
  return parts.length ? `Weekdays: ${parts.join(' · ')}` : null
}

/** The choices on the place's row: "Meat · Cholov Yisroel". */
function cardFacts(item: DirectoryResource, category: CategoryConfig): string[] {
  return secondLineFields(category.detailFields).flatMap((f) => {
    const v = (item as Record<string, unknown>)[f.key]
    if (f.type === 'boolean') return v === true ? [f.label] : []
    return selectValues(v).map((value) => f.options?.find((o) => o.value === value)?.label ?? value)
  })
}

/** The preview's description: the main fact first, then the address (a
 *  guest has to get there), then the row's facts. Cut at a whole part to
 *  stay short. */
export function placePreview(item: DirectoryResource, category: CategoryConfig): string {
  const record = item as Record<string, unknown>
  const main = category.detailFields.flatMap((f) => {
    const v = record[f.key]
    if (f.type === 'minyanim' && isMinyanim(v)) return [weekdayTimes(v)]
    if (f.type === 'hours' && isStructuredHours(v)) return [formatHoursSummary(v)]
    return []
  })
  const parts = [...main, item.address, cardFacts(item, category).join(' · ')].filter((p): p is string => !!p && !!p.trim())
  let out = ''
  for (const p of parts) {
    const next = out ? `${out}. ${p}` : p
    if (out && next.length > MAX) break
    out = next
  }
  if (out.length > MAX) out = `${out.slice(0, MAX - 1).trimEnd()}…`
  return out || category.description || category.pluralLabel
}

/** The place's photo for the preview's picture, when it has a web address. */
export function previewPhoto(item: DirectoryResource): string | null {
  const p = typeof item.photo === 'string' ? item.photo.trim() : ''
  return /^https?:\/\//.test(p) ? p : null
}
