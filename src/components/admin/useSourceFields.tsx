'use client'

import { useState, type ReactNode } from 'react'
import type { EditorRow } from '@/lib/editorRows'
import type { Attempt } from './sourceActions'
import { sourceFieldClass } from './AdminUI'

// ── A source, given in the row itself (board N4, Nov 25) ────────────────────
// Where a row needs a source, its opened box has a field under the thin
// line: "A page’s link", or "A page’s link or an email" for this week's
// schedule, opened by "Add a page" (Nov 25: not there till it's asked for).
// Change on a line opens the same field, filled in. An open field has
// its own Done (reads what it holds) and Cancel (puts it back), as a
// kosher list's has on Watches, and the row's Done waits till it closes:
// one Done at a time (the user, Nov 28, replacing Nov 25's click away).
// Escape is Cancel. It replaces the Change and Add a source screens.

export type FieldSpec = {
  /** What it saves as, within its row: one row can have two (a week's
   *  email and its page). */
  key: string
  /** Filled in with, for a Change: the address it's read from now. */
  value: string
  placeholder: string
  attempt: Attempt
  /** Takes an email as well as a page; by default, as `takesEmail(row)`
   *  says (an eruv's status does too). */
  emails?: boolean
}

/** What a row's field asks for: this week's schedule can come from an
 *  email; usual times and the rest only from a page (Nov 25). */
export function takesEmail(row: EditorRow): boolean {
  // An eruv's status comes from its page, or from the emails it sends.
  return !!row.week || row.id === 'minyans:this_week' || row.id === 'minyans:next_week' || row.fields.some((f) => f.type === 'eruvStatus')
}

export function sourcePlaceholder(row: EditorRow): string {
  return takesEmail(row) ? 'A page’s link or an email' : 'A page’s link'
}

/** Typed as an email address (a "mailto:" too), not a page. */
export function looksLikeEmail(value: string): boolean {
  return /^(mailto:)?[^\s@/]+@[^\s@/]+\.[^\s@/]+$/i.test(value.trim())
}

/** What the field says under an email (item 95, Nov 25): on this week's
 *  schedule, the address to sign up with (no Copy); anywhere else, that it
 *  takes a page, and Done refuses it. */
export function emailNote(takes: boolean, value: string, account: string | null): { refused: boolean; text: string } | null {
  if (!looksLikeEmail(value)) return null
  if (!takes) return { refused: true, text: 'This takes a page’s link, not an email' }
  return { refused: false, text: account ? `Sign up as ${account} to get its emails` : 'Sign up with the guide’s email to get its emails' }
}

/** The link that opens a row's field when it has no source yet (Nov 25:
 *  a field only once it's asked for, never sitting there unasked). */
export function addSourceWords(row: EditorRow): string {
  return sourcePlaceholder(row) === 'A page’s link or an email' ? 'Add a page or an email' : 'Add a page'
}

/** Done and Cancel under an open field: a kosher list's on Watches. */
export const FIELD_BUTTON = 'inline-flex items-center justify-center min-h-10 px-3.5 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60'

type Open = { value: string; first: string; attempt: Attempt; emails?: boolean }

export function useSourceFields({ account = null }: { account?: string | null } = {}) {
  // Per row, by key: the fields showing and what they hold.
  const [open, setOpen] = useState<Record<string, Record<string, Open>>>({})
  const [error, setError] = useState<{ row: string; text: string } | null>(null)

  const set = (row: string, key: string, next: Open | null) =>
    setOpen((o) => {
      const mine = { ...(o[row] ?? {}) }
      if (next) mine[key] = next
      else delete mine[key]
      return { ...o, [row]: mine }
    })

  /** Change on a line: its field, filled in. */
  function reveal(row: EditorRow, spec: FieldSpec) {
    set(row.id, spec.key, { value: spec.value, first: spec.value, attempt: spec.attempt, emails: spec.emails })
  }

  const isOpen = (row: EditorRow, key: string) => !!open[row.id]?.[key]
  /** A field open in the row: its Done and Cancel stand in for the row's. */
  const holds = (row: EditorRow) => Object.keys(open[row.id] ?? {}).length > 0
  const [reading, setReading] = useState<string | null>(null)

  /** The field: shown when it's been revealed, or `shown` (a row with no
   *  source, which needs one). */
  function field(row: EditorRow, spec: FieldSpec, shown = false): ReactNode {
    const now = open[row.id]?.[spec.key]
    if (!now && !shown) return null
    const value = now?.value ?? ''
    const busy = reading === `${row.id}\u0000${spec.key}`
    return (
      <div className="space-y-1.5" data-source-field>
        <input
          value={value}
          onChange={(e) => {
            setError(null)
            set(row.id, spec.key, { value: e.target.value, first: now?.first ?? '', attempt: now?.attempt ?? spec.attempt, emails: spec.emails })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && now) {
              e.preventDefault()
              void doneOne(row, spec.key)
              return
            }
            if (e.key !== 'Escape') return
            e.preventDefault()
            cancel(row, spec.key)
          }}
          placeholder={spec.placeholder}
          aria-label={spec.placeholder}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          className={sourceFieldClass}
          data-testid="source-field"
        />
        {(() => {
          const note = emailNote(spec.emails ?? takesEmail(row), value, account)
          if (!note || (error?.row === row.id && error.text === note.text)) return null
          return (
            <p className={`m-0 text-[0.8125rem] [overflow-wrap:anywhere] ${note.refused ? 'font-semibold text-red-700' : 'text-slate-500'}`} data-testid="source-field-email">
              {note.text}
            </p>
          )
        })()}
        {error?.row === row.id && <p className="m-0 text-[0.8125rem] font-semibold text-red-700">{error.text}</p>}
        {now && (
          <div className="flex gap-2 pt-0.5">
            <button type="button" disabled={busy} onClick={() => void doneOne(row, spec.key)} className={`${FIELD_BUTTON} border border-primary bg-primary text-white`}>
              {busy ? 'Reading…' : 'Done'}
            </button>
            <button type="button" disabled={busy} onClick={() => cancel(row, spec.key)} className={`${FIELD_BUTTON} border border-slate-300 bg-white text-slate-900`}>
              Cancel
            </button>
          </div>
        )}
      </div>
    )
  }

  /** One field, saved: read what it holds (unless empty or unchanged), and
   *  closed. False keeps it open, saying why. */
  async function save(row: EditorRow, key: string, f: Open): Promise<boolean> {
    const value = f.value.trim()
    if (!value || value === f.first.trim()) {
      set(row.id, key, null)
      return true
    }
    const note = emailNote(f.emails ?? takesEmail(row), value, account)
    if (note?.refused) {
      setError({ row: row.id, text: note.text })
      return false
    }
    try {
      const result = await f.attempt(value)
      if (result.failed) {
        set(row.id, key, { ...f, first: value, attempt: result.next ?? f.attempt })
        setError({ row: row.id, text: 'Couldn’t read that page' })
        return false
      }
    } catch (err) {
      setError({ row: row.id, text: err instanceof Error ? err.message : 'Could not save it.' })
      return false
    }
    set(row.id, key, null)
    setError(null)
    return true
  }

  /** The field's own Done. */
  async function doneOne(row: EditorRow, key: string) {
    const f = open[row.id]?.[key]
    if (!f) return
    setReading(`${row.id}\u0000${key}`)
    await save(row, key, f)
    setReading(null)
  }

  /** The field's Cancel (and Escape): what it held before, closed. */
  function cancel(row: EditorRow, key: string) {
    setError(null)
    set(row.id, key, null)
  }

  /** The row's Done: each field the row holds, saved; the row stays open,
   *  saying why, if one couldn't be. `shown`: the fields it offers untapped. */
  async function done(row: EditorRow, shown: FieldSpec[] = []): Promise<boolean> {
    const fields: Record<string, Open> = { ...Object.fromEntries(shown.map((f) => [f.key, { value: '', first: '', attempt: f.attempt, emails: f.emails }])), ...(open[row.id] ?? {}) }
    for (const [key, f] of Object.entries(fields)) if (!(await save(row, key, f))) return false
    setError(null)
    return true
  }

  return { field, reveal, isOpen, holds, done }
}
