import type { CategoryConfig } from './categories'
import { draftFieldsOf } from './placeDraft'
import type { DraftSubmission } from './placeDraftRun'
import { compact, hostOf, wholeName } from './placeIdentity'
import type { ListedPlace } from './placeListRead'
import { doorsOff, sameSpot, streetNumber } from './placeMatch'

// ── The three rules a list is held to (docs/design.md, Dec 31) ─────────────
// Kept by the site every time it reads one, whatever the steps before did:
//   1. Nothing vanishes: every place the list names ends somewhere that is
//      said.
//   2. A draft is the place its list means, or the admin is asked.
//   3. A condition is never dropped.
// Nine cities never seen found each of these broken by a different step
// (two readings joined, Google's place taken by a name, a quote's check).
// Each step was fixed; these look at what comes out, so the next step to
// break one is caught too. The exam marks by the same functions
// (scripts/exam/listsPath.mts). Pure.

export type Row = { name: string; address?: string | null; phone?: string | null }

/** Two addresses that can't be one place's. */
const apart = (a?: string | null, b?: string | null) => !!streetNumber(a ?? '') && !!streetNumber(b ?? '') && !sameSpot(a ?? '', b ?? '')

/** One building numbered two ways: a few doors along one street. */
const oneBuilding = (a?: string | null, b?: string | null) => doorsOff(a ?? '', b ?? '') !== null || doorsOff(b ?? '', a ?? '') !== null

/** One row of a list is another, written twice: the whole name, less what is
 *  in brackets or after a dash, and never two street numbers. Stricter on
 *  purpose than whether two are one place (placeIdentity.ts), which takes
 *  names that begin alike a few doors apart for one: asked that here, a
 *  pizza shop accounted for the restaurant beside it, and the check agreed
 *  with the mistake (South Florida's list, Dec 31). */
export const sameRow = (a: Row, b: Row) => !apart(a.address, b.address) && (wholeName(a.name) === wholeName(b.name) || (compact(a.name) !== '' && compact(a.name) === compact(b.name)))

/** Rule 1. The rows read off a list that nothing accounts for, each once. */
export function unaccounted(rows: readonly Row[], said: readonly Row[]): Row[] {
  const lost = rows.filter((r) => !said.some((s) => sameRow(r, s)))
  return lost.filter((r, i) => lost.findIndex((q) => sameRow(q, r)) === i)
}

const digits = (p?: string | null) => {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : null
}

/** Rule 2. Whether a draft's address or phone is the one its list gives. A
 *  list that gives neither vouches for no place. */
export function atItsListsPlace(row: Row, draft: { address?: string | null; phone?: string | null }): boolean {
  if (digits(row.phone) && digits(row.phone) === digits(draft.phone)) return true
  return !!streetNumber(row.address ?? '') && !!streetNumber(draft.address ?? '') && !apart(row.address, draft.address)
}

/** The questions about a draft an admin sees on its front. */
const asks = (d: DraftSubmission, key: string) => d.draft.look.some((l) => l.key === key && l.kind === 'doubt')

/** Rule 3. Whether what a list says against or beside its certifying a place
 *  is on the draft: in the box for what isn't certified, or asked. */
export function saysItsCondition(row: Pick<ListedPlace, 'all_kosher' | 'notes'>, draft: DraftSubmission, category: CategoryConfig): boolean {
  if (row.all_kosher !== false && !row.notes?.trim()) return true
  const cert = draftFieldsOf(category).hechsher
  if (!cert) return true
  const note = cert.caveat ? draft.details[cert.caveat.noteField] : null
  return !!note || asks(draft, cert.key)
}

/** A draft from a list's row, with whatever rule 2 or 3 finds missing asked
 *  of the admin. The same draft when both hold. */
export function heldToRules(row: ListedPlace, draft: DraftSubmission, category: CategoryConfig, listUrl: string): DraftSubmission {
  const look = [...draft.draft.look]
  if (!atItsListsPlace(row, draft) && !asks(draft, 'place')) look.unshift({ key: 'place', label: 'Google Maps', why: `Its list says ${[row.name.trim(), row.address?.trim(), row.phone?.trim()].filter(Boolean).join(', ')}. Is this the place?`, kind: 'doubt' })
  // The same phone at another address: it moved, or one of the two is wrong.
  else if (apart(row.address, draft.address) && !oneBuilding(row.address, draft.address) && !asks(draft, 'place') && !asks(draft, 'address')) look.push({ key: 'address', label: 'Address', why: `Its list gives another: ${row.address!.trim()}`, kind: 'doubt' })
  const cert = draftFieldsOf(category).hechsher
  if (cert && !saysItsCondition(row, draft, category)) look.push({ key: cert.key, label: cert.label, why: `Its list adds: ${row.not_kosher?.trim() || row.notes?.trim() || 'not all of it is certified'}`, kind: 'doubt' })
  // And never its list's own page as its website.
  const details = { ...draft.details }
  const sources = { ...draft.draft.sources }
  for (const [k, v] of Object.entries(details)) {
    if (sources[k]?.from !== 'site' || typeof v !== 'string' || !/^https?:\/\//i.test(v) || hostOf(v) !== hostOf(listUrl)) continue
    delete details[k]
    delete sources[k]
  }
  return look.length === draft.draft.look.length && Object.keys(details).length === Object.keys(draft.details).length ? draft : { ...draft, details, draft: { ...draft.draft, look, sources } }
}
