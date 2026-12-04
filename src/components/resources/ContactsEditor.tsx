'use client'

import { useEffect, useState } from 'react'
import { isSectionedBikurCholim, type CategoryField } from '@/lib/categories'
import { contactSections, readContacts, sectionKey, sectionName, type ContactEntry } from '@/lib/contacts'
import { formatPhone } from '@/lib/validation'
import { ChevronRightIcon, PlusIcon } from '@/components/icons'
import { MARK_ROW, MarkTag } from './editorParts'

// ── A list of people, in the whole-listing editor ───────────────────────────
// (agreed Oct 11, canvas boards "Who to call" and "One person"). One row per
// person, as the minyan list has one per minyan; tap one for its own screen
// (name, phone, email, a note) with Remove at its foot, or Add a person.
// Who and Website show only on an entry that already has them: nobody had
// filled them in, and six boxes a person made the hospital the longest
// screen on the site.
//
// The one bikur cholim field (Dec 1, board K3) is in sections, Refuah's
// kinds of help: each section's small heading says how many and where they
// came from ("2 · 1 from Refuah, 1 added by hand"), its entries under it,
// and Add an entry asks which section. On To do (`was`, board K2) what the
// change adds is yellow, a section it starts says New, and an entry it
// takes off is struck through, "No longer on Refuah"; one added by hand
// says it stays.

const input = 'h-11.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[0.96875rem] text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none'

export default function ContactsEditor({
  field,
  value,
  onChange,
  onStep,
  reopen,
  place,
  was,
}: {
  field: CategoryField
  value: unknown
  onChange: (v: ContactEntry[]) => void
  /** A person opened: their name and the way back, for the sheet's header. */
  onStep: (step: { title: string; back: () => void; id?: string } | null) => void
  /** A person to open, or none, asked for by the host (Back, Forward or a
   *  reload onto it, in the admin): by their place in the list, or 'new'. */
  reopen?: { id: string | null; n: number } | null
  place: string
  /** The listing as it is, on To do: what the change does is marked. */
  was?: unknown
}) {
  const entries = readContacts(value)
  const sectioned = isSectionedBikurCholim(field)
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const [asked, setAsked] = useState<number | null>(null)
  if (reopen && reopen.n !== asked) {
    setAsked(reopen.n)
    const id = reopen.id
    setOpen(id === null ? null : id === 'new' ? 'new' : entries[Number(id)] ? Number(id) : null)
  }
  const title = open === null ? null : open === 'new' ? (sectioned ? 'Add an entry' : 'Add a person') : entries[open]?.name || 'A person'
  const stepId = open === null ? undefined : String(open)
  useEffect(() => {
    onStep(title ? { title, back: () => setOpen(null), id: stepId } : null)
  }, [title, stepId, onStep])
  useEffect(() => () => onStep(null), [onStep])

  if (open !== null) {
    const start: ContactEntry = open === 'new' ? { name: '' } : entries[open]
    return (
      <Person
        key={String(open)}
        start={start}
        sections={sectioned ? contactSections(entries).map((x) => x.key) : null}
        under={`${field.label} · ${place}`}
        onDone={(entry) => {
          if (entry.name.trim()) onChange(open === 'new' ? [...entries, entry] : entries.map((e, i) => (i === open ? entry : e)))
          setOpen(null)
        }}
        onRemove={
          open === 'new'
            ? undefined
            : () => {
                onChange(entries.filter((_, i) => i !== open))
                setOpen(null)
              }
        }
      />
    )
  }

  if (sectioned) return <Sections field={field} entries={entries} was={was} onOpen={setOpen} />

  return (
    <div data-testid={`contacts-${field.key}`}>
      <p className="pb-0.5 text-[0.78125rem] font-extrabold uppercase tracking-[0.04em] text-muted">{field.label}</p>
      <ul className="divide-y divide-slate-200/70">
        {entries.map((e, i) => (
          <li key={`${e.name}:${i}`}>
            <button type="button" onClick={() => setOpen(i)} className="flex min-h-13 w-full cursor-pointer items-center gap-2.5 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-[0.96875rem] font-bold text-slate-900">{e.name}</span>
                {(e.phones?.length || e.email) && (
                  <span className="mt-0.5 block truncate text-[0.84375rem] text-muted">{[...(e.phones ?? []).map(formatPhone), e.email].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setOpen('new')}
        className="mt-2 flex h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-primary hover:bg-slate-50"
      >
        <PlusIcon className="h-4 w-4" />
        Add a person
      </button>
    </div>
  )
}

const sameEntry = (a: ContactEntry, b: ContactEntry) => sectionKey(a.section) === sectionKey(b.section) && a.name.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** "1 · from Refuah", "2 · 1 from Refuah, 1 added by hand". */
export function sectionSources(entries: readonly ContactEntry[]): string {
  const refuah = entries.filter((e) => e.source).length
  const hand = entries.length - refuah
  const from = entries.find((e) => e.source)?.source ?? 'Refuah'
  const said = refuah && hand ? `${refuah} from ${from}, ${hand} added by hand` : refuah ? `from ${from}` : 'added by hand'
  return `${entries.length} · ${said}`
}

/** The one bikur cholim field: a section at a time (K3), marked on To do (K2). */
function Sections({ field, entries, was, onOpen }: { field: CategoryField; entries: ContactEntry[]; was: unknown; onOpen: (i: number | 'new') => void }) {
  const marking = was !== undefined
  const before = readContacts(was)
  const hadSection = new Set(before.map((e) => sectionKey(e.section)))
  const gone = marking ? before.filter((b) => !entries.some((e) => sameEntry(e, b))) : []
  const keys = contactSections([...entries, ...gone]).map((x) => x.key)
  return (
    <div data-testid={`contacts-${field.key}`} className="space-y-3">
      {keys.map((key) => {
        const here = entries.map((e, i) => ({ e, i })).filter(({ e }) => sectionKey(e.section) === key)
        const off = gone.filter((e) => sectionKey(e.section) === key)
        const fresh = marking && !hadSection.has(key)
        return (
          <div key={key} data-testid="contact-section" className={fresh ? `-mx-2 rounded-xl px-2 py-1 ${MARK_ROW.New}` : ''}>
            <div className="flex items-center gap-2">
              <p className="text-[0.78125rem] font-extrabold uppercase tracking-[0.04em] text-muted">{sectionName(key)}</p>
              {fresh && <MarkTag mark="New" />}
            </div>
            {here.length > 0 && <p className="text-[0.8125rem] text-muted">{sectionSources(here.map((h) => h.e))}</p>}
            <ul className="divide-y divide-slate-200/70">
              {here.map(({ e, i }) => {
                const added = marking && !fresh && !before.some((b) => sameEntry(e, b))
                return (
                  <li key={`${e.name}:${i}`} className={added ? `-mx-2 rounded-lg px-2 ${MARK_ROW.New}` : ''}>
                    <button type="button" onClick={() => onOpen(i)} className="flex min-h-13 w-full cursor-pointer items-center gap-2.5 py-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.96875rem] font-bold text-slate-900">{e.name}</span>
                        {(e.phones?.length || e.email) && (
                          <span className="mt-0.5 block truncate text-[0.84375rem] text-muted">{[...(e.phones ?? []).map(formatPhone), e.email].filter(Boolean).join(' · ')}</span>
                        )}
                        {marking && !e.source && <span className="mt-0.5 block text-[0.8125rem] font-semibold text-muted">Not from Refuah · stays</span>}
                      </span>
                      {added && <MarkTag mark="New" />}
                      <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  </li>
                )
              })}
              {off.map((e) => (
                <li key={`gone:${e.name}`} className={`-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2 ${MARK_ROW['Taken off']}`} data-testid="contact-gone">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.96875rem] font-bold text-muted line-through">{e.name}</span>
                    <span className="mt-0.5 block text-[0.8125rem] font-semibold text-red-800">No longer on {e.source ?? 'Refuah'}</span>
                  </span>
                  <MarkTag mark="Taken off" />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <button
        type="button"
        onClick={() => onOpen('new')}
        className="flex h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-primary hover:bg-slate-50"
      >
        <PlusIcon className="h-4 w-4" />
        Add an entry
      </button>
    </div>
  )
}

const NEW_SECTION = '__new'

function Person({
  start,
  under,
  sections,
  onDone,
  onRemove,
}: {
  start: ContactEntry
  under: string
  /** The one bikur cholim field's sections, to pick from; null for a plain list. */
  sections: string[] | null
  onDone: (e: ContactEntry) => void
  onRemove?: () => void
}) {
  const [entry, setEntry] = useState<ContactEntry>(start)
  const [pick, setPick] = useState(start.section ? sectionKey(start.section) : '')
  const [typed, setTyped] = useState('')
  const [phones, setPhones] = useState((start.phones ?? []).join(', '))
  const set = (p: Partial<ContactEntry>) => setEntry((e) => ({ ...e, ...p }))
  const done = () => {
    const list = phones.split(/[,;]/).map((p) => p.trim()).filter(Boolean)
    const clean: ContactEntry = { ...entry, name: entry.name.trim() }
    if (list.length > 0) clean.phones = list
    else delete clean.phones
    for (const k of ['who', 'email', 'web', 'note'] as const) {
      if (!clean[k]?.trim()) delete clean[k]
    }
    if (sections) clean.section = pick === NEW_SECTION ? sectionKey(typed) : pick
    onDone(clean)
  }
  const noSection = !!sections && (pick === '' || (pick === NEW_SECTION && !typed.trim()))
  const line = (label: string, value: string, change: (v: string) => void, props: { type?: string; placeholder?: string } = {}) => (
    <label className="block space-y-1.5">
      <span className="block text-[0.875rem] font-bold text-slate-700">{label}</span>
      <input value={value} onChange={(e) => change(e.target.value)} className={input} {...props} />
    </label>
  )
  return (
    <div className="space-y-4" data-testid="contact-one">
      <p className="-mt-1 text-[0.875rem] text-muted">{under}</p>
      {sections && (
        <label className="block space-y-1.5">
          <span className="block text-[0.875rem] font-bold text-slate-700">Section</span>
          <select value={pick} onChange={(e) => setPick(e.target.value)} className={input}>
            <option value="" disabled>
              Pick one
            </option>
            {[...new Set([...sections, ...(pick && pick !== NEW_SECTION ? [pick] : [])])].map((k) => (
              <option key={k} value={k}>
                {sectionName(k)}
              </option>
            ))}
            <option value={NEW_SECTION}>A new section…</option>
          </select>
        </label>
      )}
      {sections && pick === NEW_SECTION && line('New section’s name', typed, setTyped, { placeholder: 'Medical equipment' })}
      {line('Name', entry.name, (v) => set({ name: v }))}
      {start.who && line('Who', entry.who ?? '', (v) => set({ who: v }))}
      {line('Phone', phones, setPhones, { type: 'tel' })}
      {line('Email', entry.email ?? '', (v) => set({ email: v }), { type: 'email' })}
      {start.web && line('Website', entry.web ?? '', (v) => set({ web: v }))}
      {line('Note (optional)', entry.note ?? '', (v) => set({ note: v }), { placeholder: 'Call to arrange' })}
      <button type="button" onClick={done} disabled={noSection} className="h-12 w-full cursor-pointer rounded-full bg-primary text-[1rem] font-bold text-white disabled:cursor-default disabled:opacity-50">
        Done
      </button>
      {onRemove && (
        <p className="text-center">
          <button type="button" onClick={onRemove} className="min-h-11 cursor-pointer text-[0.9375rem] font-bold text-red-700">
            {sections ? 'Remove this entry' : 'Remove this person'}
          </button>
        </p>
      )}
    </div>
  )
}
