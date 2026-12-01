'use client'

import type { ReactNode } from 'react'
import EruvMapPreview from './EruvMapPreview'
import { Pill } from './JobBoxes'
import { statusPill } from '@/lib/eruvJob'
import type { AdminEruv } from '@/lib/eruvStore'
import { partNames } from '@/lib/eruvLine'
import { readEruvStatus, readMapLine } from '@/lib/eruvFieldTypes'
import type { CategoryField } from '@/lib/categories'
import type { EruvTone } from '@/lib/eruv'
import { shortDay } from '@/lib/todo'
import { editorFieldLabel } from '@/components/resources/editorParts'

// An eruv's Status and Map rows as an admin opens them on Places (tracker
// 110, step 4): the same rows every place has, with what only these two
// kinds of field hold. Where each is read from is the row's source line
// (its Change reads the new page at once); what's here is what an admin
// sets about it, saved with Update the listing (adminEruvStatus,
// adminMapLine).

const DOT: Record<EruvTone, string> = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500', grey: 'bg-slate-400' }

/** A closed row on Places says what its source gave, not where it's from
 *  (board H5, Dec 1): Status as visitors see it ("Up"), Boundary "On the
 *  map" and when it last changed. Where from is the row's source line.
 *  Undefined for any other row, or before anything was read. */
export function eruvRowValue(fields: readonly CategoryField[], eruv: AdminEruv | undefined, now: number, timezone: string): ReactNode | undefined {
  if (!eruv || fields.length !== 1) return undefined
  const f = fields[0]
  if (f.type === 'eruvStatus' && (eruv.statusUrl || eruv.statusEmail)) {
    const pill = statusPill(eruv, new Date(now), timezone)
    return (
      <span className="inline-flex items-center gap-1.5" data-testid="row-value">
        <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[pill.tone]}`} />
        {pill.text}
      </span>
    )
  }
  if (f.type === 'mapLine' && eruv.lineUrl) {
    if (!eruv.rawLine) return <span data-testid="row-value">{eruv.lineError ? 'Couldn’t read its map' : 'Not read yet'}</span>
    return <span data-testid="row-value">{eruv.lineSince ? `On the map · Changed ${shortDay(eruv.lineSince)}` : 'On the map'}</span>
  }
  return undefined
}

const CLEAR = 'cursor-pointer text-[0.8125rem] font-semibold text-primary hover:underline'

/** Status: what it says now (whether its page dates each week's post is
 *  worked out from the post, board H6), and a visitor's approved word (board G2), which an admin can take back. */
export function EruvStatusAdmin({ eruv, now, timezone, value, onChange }: { eruv: AdminEruv | undefined; now: number; timezone: string; value: unknown; onChange: (v: unknown) => void }): ReactNode {
  const v = readEruvStatus(value)
  const pill = eruv ? statusPill(eruv, new Date(now), timezone) : null
  return (
    <div className="space-y-3">
      {eruv?.status && pill && (
        <div className="flex flex-col items-start gap-1.5">
          <Pill tone={pill.tone}>{pill.text}</Pill>
          {eruv.statusWords && <p className="m-0 text-sm text-slate-700">{eruv.statusWords}</p>}
        </div>
      )}
      {v?.said && (
        <p className="m-0 flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-slate-600" data-testid="eruv-status-said">
          <span>
            {v.said.status === 'up' ? 'Up' : 'Down'}, from a visitor · {shortDay(v.said.at)}
          </span>
          <button type="button" className={CLEAR} onClick={() => onChange({ ...v, said: undefined })}>
            Clear
          </button>
        </p>
      )}
    </div>
  )
}

/** Map: the map as it shows, which of its parts show and whether its
 *  markers do (ticked is shown), and the visitors' notes on it (board G3),
 *  each cleared here. A marker is a part too (Lower Merion's old reroute
 *  alerts), but not while its markers are hidden. */
export function EruvMapAdmin({ eruv, value, onChange }: { eruv: AdminEruv | undefined; value: unknown; onChange: (v: unknown) => void }): ReactNode {
  const v = readMapLine(value)
  if (!v) return null
  const leaveOut = v.leaveOut ?? []
  const hide = !!v.hidePoints
  const raw = eruv?.rawLine ?? null
  const names = raw ? (hide ? partNames({ lines: raw.lines }) : partNames(raw)) : []
  const set = (next: Partial<typeof v>) => onChange({ ...v, ...next })
  return (
    <div className="space-y-3">
      {raw && <EruvMapPreview file={raw} leaveOut={leaveOut} hideMarks={hide} />}
      {!!eruv?.lineMissing.length && (
        <p className="m-0 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="eruv-line-missing">
          No longer in its map: {eruv.lineMissing.map((n) => `“${n}”`).join(', ')}
        </p>
      )}
      {names.length > 1 && (
        <fieldset className="m-0 border-0 p-0">
          <legend className={editorFieldLabel}>Parts shown</legend>
          <div className="mt-1 flex flex-col gap-1.5">
            {names.map((n) => (
              <label key={n} className="flex items-center gap-2 text-[0.9375rem] text-slate-800">
                <input type="checkbox" checked={!leaveOut.includes(n)} onChange={(e) => set({ leaveOut: e.target.checked ? leaveOut.filter((x) => x !== n) : [...leaveOut, n] })} />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {raw?.marks?.length ? (
        <label className="flex items-center gap-2 text-[0.9375rem] text-slate-800">
          <input type="checkbox" checked={!hide} onChange={(e) => set({ hidePoints: !e.target.checked || undefined })} />
          Its markers
        </label>
      ) : null}
      {!!v.notes?.length && (
        <div data-testid="eruv-map-notes">
          <p className={editorFieldLabel}>From visitors</p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {v.notes.map((n, i) => (
              <li key={`${n.on}-${i}`} className="flex flex-wrap items-baseline gap-x-3 text-[0.9375rem] text-slate-800">
                <span className="min-w-0 grow">
                  “{n.text}” <span className="text-[0.8125rem] text-slate-500">· {shortDay(n.on)}</span>
                </span>
                <button type="button" className={CLEAR} aria-label={`Clear “${n.text}”`} onClick={() => set({ notes: v.notes!.filter((_, j) => j !== i) })}>
                  Clear
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
