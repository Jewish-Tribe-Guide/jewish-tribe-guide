'use client'

import type { ReactNode } from 'react'
import type { CategoryField } from '@/lib/categories'
import { MAX_EVENTS, type ListingEvent } from '@/lib/events'
import { PlusIcon } from '@/components/icons'

// ── A place's events, edited (events.ts) ────────────────────────────────────
// As a list of contacts is (ContactsInput): each event a small box of its
// parts, a Remove on each, "Add an event" under them. Kept as typed;
// readEvents tidies it wherever it's read, so an event without a name or a
// day is never shown or sent.

type Draft = Partial<ListingEvent> & { name: string }

const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary'

function draftsOf(v: unknown): Draft[] {
  if (!Array.isArray(v)) return []
  return v.filter((e): e is Draft => !!e && typeof e === 'object' && !Array.isArray(e)).map((e) => ({ ...e, name: typeof e.name === 'string' ? e.name : '' }))
}

export default function EventsInput({ field, label, value, onChange }: { field: CategoryField; label?: string; value: unknown; onChange: (v: unknown) => void }) {
  const entries = draftsOf(value)
  const set = (i: number, patch: Partial<Draft>) => onChange(entries.map((e, j) => (j === i ? { ...e, ...patch } : e)))
  const id = (i: number, part: string) => `event-${field.key}-${i}-${part}`
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-slate-700">{label ?? field.label}</legend>
      <div className="space-y-2.5">
        {entries.map((e, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5" data-testid="event-entry">
            <div className="flex items-center gap-2">
              <label htmlFor={id(i, 'name')} className="sr-only">
                Name
              </label>
              <input id={id(i, 'name')} value={e.name} onChange={(ev) => set(i, { name: ev.target.value })} placeholder="Chanukah party" className={`${inputClass} font-semibold`} />
              <button
                type="button"
                onClick={() => onChange(entries.filter((_, j) => j !== i))}
                aria-label={`Remove ${e.name || 'this event'}`}
                className="shrink-0 cursor-pointer px-1.5 text-sm font-semibold text-red-600 hover:underline"
              >
                Remove
              </button>
            </div>
            <Small label="Day" htmlFor={id(i, 'date')}>
              <input id={id(i, 'date')} type="date" value={e.date ?? ''} onChange={(ev) => set(i, { date: ev.target.value })} className={inputClass} />
            </Small>
            <Small label="Starts" htmlFor={id(i, 'start')}>
              <input id={id(i, 'start')} type="time" value={e.start ?? ''} onChange={(ev) => set(i, { start: ev.target.value || undefined })} className={inputClass} />
            </Small>
            <Small label="Ends" htmlFor={id(i, 'end')}>
              <input id={id(i, 'end')} type="time" value={e.end ?? ''} onChange={(ev) => set(i, { end: ev.target.value || undefined })} className={inputClass} />
            </Small>
            <Small label="Where" htmlFor={id(i, 'where')}>
              <input id={id(i, 'where')} value={e.where ?? ''} onChange={(ev) => set(i, { where: ev.target.value })} placeholder="Social hall" className={inputClass} />
            </Small>
            <Small label="For" htmlFor={id(i, 'forWhom')}>
              <input id={id(i, 'forWhom')} value={e.forWhom ?? ''} onChange={(ev) => set(i, { forWhom: ev.target.value })} placeholder="Everyone, Women, Families" className={inputClass} />
            </Small>
            <Small label="Link" htmlFor={id(i, 'link')}>
              <input id={id(i, 'link')} value={e.link ?? ''} onChange={(ev) => set(i, { link: ev.target.value })} placeholder="A sign-up, or its page" className={inputClass} />
            </Small>
            <Small label="Note" htmlFor={id(i, 'note')}>
              <textarea id={id(i, 'note')} value={e.note ?? ''} onChange={(ev) => set(i, { note: ev.target.value })} rows={2} placeholder="Bring a menorah." className={inputClass} />
            </Small>
          </div>
        ))}
      </div>
      {entries.length < MAX_EVENTS && (
        <button
          type="button"
          onClick={() => onChange([...entries, { name: '' }])}
          className="mt-2 flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-bold text-primary hover:underline"
        >
          <PlusIcon className="h-4 w-4" />
          {entries.length ? 'Add another' : 'Add an event'}
        </button>
      )}
    </fieldset>
  )
}

function Small({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
      <label htmlFor={htmlFor} className="text-xs text-muted">
        {label}
      </label>
      {children}
    </div>
  )
}
