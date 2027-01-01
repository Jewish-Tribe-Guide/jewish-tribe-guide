'use client'

import type { DraftLook as Look, DraftSource, PlaceDraft } from '@/lib/placeDraft'
import { rowHas, rowIsEmpty, type EditorRow, type EditorValues } from '@/lib/editorRows'

// A drafted place, opened (To do, and set-up's Add places), is one listing
// (the owner, Dec 31: "'Look at these' vs 'the other 3' is that a little
// confusing? Should it just be the regular listing and what it couldn't
// find is in 'not found'"): each thing to check is said in the row it is
// about, and each blank is "Not found" where it would be. It was two lists
// over a folded listing from Dec 24 (boards E1 to E5). The rows are the
// site's own editor (TodoNewPlace); the reading is placeDraftRun.ts.

export type RowCheck = { asks: Look[]; blanks: Look[] }

const valueOf = (key: string, v: EditorValues) => (key === 'address' || key === 'place' ? v.address : key === 'phone' ? v.phone : v.details[key])
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')
const has = (v: unknown) => (typeof v === 'string' ? !!v.trim() : Array.isArray(v) ? v.length > 0 : !!v)
export const lookId = (l: Look) => `${l.key}:${l.why}`

/** What each row has to say: a doubt until it's answered (its value changed,
 *  or said to be right), a blank until it's filled. One about the place
 *  itself, or with no row of its own, is said by its name. */
export function rowChecks(draft: PlaceDraft, rows: readonly EditorRow[], start: EditorValues, now: EditorValues, settled: ReadonlySet<string>): Map<string, RowCheck> {
  const out = new Map<string, RowCheck>()
  const add = (id: string, what: keyof RowCheck, l: Look) => {
    const c = out.get(id) ?? { asks: [], blanks: [] }
    c[what].push(l)
    out.set(id, c)
  }
  for (const l of draft.look) {
    const mine = rows.filter((r) => r.fields.some((f) => f.key === l.key) || ((l.key === 'address' || l.key === 'place') && rowHas(r, 'address')) || (l.key === 'phone' && rowHas(r, 'phone')))
    const home = mine[0]?.id ?? rows.find((r) => r.kind === 'name')?.id
    if (!home) continue
    if (l.kind === 'blank') {
      if (has(valueOf(l.key, now))) continue
      // No times: each of the usual boxes, not the first alone.
      const boxes = mine.filter((r) => r.kind === 'minyans' && !r.week && rowIsEmpty(r, now))
      for (const id of boxes.length ? boxes.map((r) => r.id) : [home]) add(id, 'blanks', l)
    } else if (!settled.has(lookId(l)) && (l.key === 'kind' || same(valueOf(l.key, start), valueOf(l.key, now)))) add(home, 'asks', l)
  }
  return out
}

/** A doubt in its row: its own words, and what it's about where the row
 *  doesn't say. */
export function askWords(l: Look, rowTitle: string): string {
  if (l.key === 'kind' || (l.key === 'place' && !l.why.endsWith('?'))) return `${l.label}${l.label.endsWith('?') ? '' : ':'} ${l.why}`
  if (l.key === 'place' || l.label.toLowerCase().includes(rowTitle.trim().toLowerCase())) return l.why
  return `${l.label}: ${l.why}`
}

/** A closed row's line under what it holds, and its colour. */
export function checkLine(c: RowCheck | undefined, row: EditorRow, empty: boolean): { ask?: string; missing?: string } | null {
  if (!c) return null
  return {
    ...(c.asks.length ? { ask: c.asks.map((l) => askWords(l, row.title)).join('. ') } : {}),
    // A row with something in it says which part of it is missing.
    ...(c.blanks.length ? { missing: empty ? 'Not found' : `${c.blanks.map((l) => l.label).join(', ')} not found` } : {}),
  }
}

/** Over an open row's fields: why it asks, or why it's blank; the words its
 *  fact was read from, and the page; and, for a doubt about something that
 *  is there, the answer that it's right. */
export function RowNote({ check, row, source, values, onRight }: { check: RowCheck | undefined; row: EditorRow; source: DraftSource | undefined; values: EditorValues; onRight: (looks: Look[]) => void }) {
  const asks = check?.asks ?? []
  const sure = asks.filter((l) => l.key === 'kind' || has(valueOf(l.key, values)))
  if (!asks.length && !check?.blanks.length && !source?.quote) return null
  return (
    <div className="space-y-3" data-testid="draft-note">
      {asks.length > 0 && (
        <div className="flex flex-col items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3">
          {asks.map((l) => (
            <p key={lookId(l)} className="m-0 text-[0.9375rem] text-slate-900">
              {askWords(l, row.title)}
            </p>
          ))}
          {sure.length > 0 && (
            <button type="button" onClick={() => onRight(sure)} className="min-h-11 cursor-pointer rounded-full border border-slate-300 bg-white px-4 text-[0.9375rem] font-bold text-ink">
              {sure.some((l) => l.key === 'place') ? 'Yes, this is it' : sure.every((l) => l.key === 'kind') ? 'It belongs here' : 'It’s right'}
            </button>
          )}
        </div>
      )}
      {check?.blanks.map((l) => (
        <p key={lookId(l)} className="m-0 text-[0.84375rem] text-slate-600">
          {l.label.toLowerCase() === row.title.toLowerCase() ? l.why : `${l.label}: ${l.why}`}
        </p>
      ))}
      {source && <DraftSaid source={source} />}
    </div>
  )
}

/** The words a fact was read from, and the page (E4). */
function DraftSaid({ source }: { source: DraftSource }) {
  if (!source.quote) return null
  return (
    <div data-testid="draft-said" className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
      <p className="m-0 text-[0.84375rem] text-slate-500">{source.from === 'list' ? 'Its site says, and its certifier’s list names it' : 'Its page says'}</p>
      <p className="m-0 text-[0.9375rem] text-slate-900">“{source.quote}”</p>
      {source.url && (
        <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-[0.84375rem] font-semibold text-primary underline-offset-2 hover:underline">
          {source.from === 'list' ? 'See the list' : 'See it on the page'}
        </a>
      )}
    </div>
  )
}
