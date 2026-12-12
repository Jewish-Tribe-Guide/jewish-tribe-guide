import { visitorChanges } from './changeParts'
import type { CategoryConfig } from './categories'
import type { SentUpdate } from './yourUpdates'
import type { DirectoryResource, ResourceSubmission } from '@/types'

// "What you sent" on You (take 2, Dec 11): kept on the phone as it was
// sent, a line for each value, said as What changed says an approved edit
// (changeParts: the new value only). A new place's name is its sheet's
// title, so it isn't a line too. Apart from yourUpdates.ts so the tab's
// dot, on every page, doesn't carry the diff.

export function sentFromListing(existing: DirectoryResource | null | undefined, payload: ResourceSubmission, category: CategoryConfig | undefined): SentUpdate | undefined {
  if (!category) return undefined
  try {
    const rows = visitorChanges(existing ?? null, payload, category.detailFields)
      .filter((p) => existing || p.key !== 'name')
      .map((p) => ({ label: p.label, value: p.value }))
    return rows.length ? { rows } : undefined
  } catch {
    // Best-effort: the update is kept without it.
    return undefined
  }
}

/** A line the box read ("Hours: Friday 7 AM – 6 PM") as a label and a
 *  value; one with no label stays whole. */
export function sentFromLines(lines: readonly string[]): SentUpdate | undefined {
  const rows = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const at = l.indexOf(': ')
      return at > 0 && at < 30 ? { label: l.slice(0, at), value: l.slice(at + 2) } : { label: '', value: l }
    })
  return rows.length ? { rows } : undefined
}
