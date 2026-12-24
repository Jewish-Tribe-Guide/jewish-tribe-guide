'use client'

import { useState } from 'react'
import { PlusIcon } from '@/components/icons'
import { ADMIN_CARD, AdminBack, AdminEmpty, AdminRow, sourceFieldClass } from './AdminUI'
import { FIELD_BUTTON } from './useSourceFields'
import type { AdminApi } from '@/lib/adminApi'

// Lists, in Places (boards L3 and L4, Dec 24): the lists of places the
// site keeps reading, where their places are. The user: "A list is a list
// of places", and a list being read "isn't a setting". Until then a list
// was added and removed on a Watches job's page (KosherLists); a
// community's admin has no Watches tab now.
//
// Lists: each one's name and how many of the guide's places are on it; a
// row adds one, by its address. One list: its places, the list itself to
// open, and Remove, with Undo. Nothing says when it was read or
// that it's being read (the user, Dec 24: "admins don't think or shouldn't
// think in watch terms… it's all places for them. like we have this list
// added to the site. remove this list?"). One that can't be opened says
// so: that's about the list.

/** A list being read, as the nightly job keeps it (nightKinds' tracked). */
/** `page`: the page its places are on ("Food"), when they're on one: a
 *  list is a list of one kind of place. `events`: a calendar, which is a
 *  list of events (the user, Dec 24: "A calendar is a list of events,
 *  which are places"); until then a calendar was added on the Events
 *  job's page under Watches (EventSources). An event doesn't keep which
 *  calendar it came from, so a calendar has no count and no rows. */
export type ReadList = { id: string; name: string; url: string; status: string; bad: boolean; places: number; page?: string; events?: boolean }

/** A list by its name, however it's written: the nightly job names it
 *  "Keystone-K" and a place's coverage "Keystone-K’s list". */
export const listKey = (name: string) => name.toLowerCase().replace(/[’']s\b/g, '').replace(/\b(kosher )?list\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

const plural = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`

export function ListsRow({ lists, onOpen }: { lists: readonly ReadList[]; onOpen: () => void }) {
  return (
    <section aria-label="Lists" className={ADMIN_CARD} data-testid="lists-row">
      <AdminRow onClick={onOpen} name="Lists" aside={String(lists.length)} />
    </section>
  )
}

export function ListsScreen({ lists, api, calendars, onOpen, onBack, onChanged }: { lists: readonly ReadList[]; api: AdminApi; /** Whether the guide has a page of events for a calendar to fill. */ calendars: boolean; onOpen: (name: string) => void; onBack: () => void; onChanged: () => Promise<void> }) {
  const [adding, setAdding] = useState<false | 'list' | 'calendar'>(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function add() {
    setBusy(true)
    setError(null)
    try {
      if (adding === 'calendar') await api.post('/api/admin/watches/events', { action: 'add', url: url.trim() }, 'Could not read that calendar.')
      else await api.post('/api/admin/watches', { action: 'add', url: url.trim(), purpose: 'kosher' }, 'Could not read that list.')
      setAdding(false)
      setUrl('')
      await onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : adding === 'calendar' ? 'Could not read that calendar.' : 'Could not read that list.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4" data-testid="lists-screen">
      <AdminBack back={{ label: 'Places', onClick: onBack }} title="Lists" />
      {lists.length === 0 ? (
        <AdminEmpty>No lists yet.</AdminEmpty>
      ) : (
        <section aria-label="Lists added" className={ADMIN_CARD}>
          {lists.map((l) => (
            <AdminRow key={l.id} onClick={() => onOpen(l.name)} name={l.name} line={l.bad ? <span className="font-semibold text-amber-800">{l.status}</span> : undefined} aside={l.events ? 'Events' : l.page ? `${l.page} · ${plural(l.places)}` : plural(l.places)} />
          ))}
        </section>
      )}
      {adding ? (
        <form
          className={`${ADMIN_CARD} flex flex-col gap-2 p-4`}
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} aria-label={adding === 'calendar' ? 'The calendar’s address' : 'The list’s address'} placeholder={adding === 'calendar' ? 'The calendar’s address' : 'The list’s address'} inputMode="url" autoCapitalize="none" autoCorrect="off" className={sourceFieldClass} />
          {error && <p className="m-0 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !url.trim()} className={`${FIELD_BUTTON} border border-primary bg-primary text-white`}>
              {busy ? 'Reading…' : 'Add it'}
            </button>
            <button type="button" disabled={busy} onClick={() => setAdding(false)} className={`${FIELD_BUTTON} border border-slate-300 bg-white text-slate-900`}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-x-6">
          <button type="button" onClick={() => setAdding('list')} className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.9375rem] font-semibold text-primary">
            <PlusIcon className="h-4 w-4" /> Add a list
          </button>
          {calendars && (
            <button type="button" onClick={() => setAdding('calendar')} className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.9375rem] font-semibold text-primary">
              <PlusIcon className="h-4 w-4" /> Add a calendar
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** "keystone-k.org/establishments": an address as a person would say it. */
export function shortAddress(url: string): string {
  try {
    const u = new URL(url)
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`
  } catch {
    return url
  }
}

/** One list's heading: its name, its own address to open, and Remove. One
 *  button, which acts at once and then offers Undo (the user, Dec 24, on
 *  a drawing of Remove asking first: "why are there like three things on
 *  the top right"). Its places are Places' own rows, under it, and stay in
 *  the guide. `onBack(changed)`: whether it was removed, so the lists are
 *  read again. */
export function OneListHead({ list, api, onBack }: { list: ReadList; api: AdminApi; onBack: (changed: boolean) => void }) {
  const [removed, setRemoved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(what: () => Promise<unknown>, failed: string, after: boolean) {
    setBusy(true)
    setError(null)
    try {
      await what()
      setRemoved(after)
    } catch (err) {
      setError(err instanceof Error ? err.message : failed)
    } finally {
      setBusy(false)
    }
  }
  const remove = () => run(() => api.post('/api/admin/watches', { action: 'remove', id: list.id }, 'Could not remove it.'), 'Could not remove it.', true)
  const undo = () =>
    run(
      () => (list.events ? api.post('/api/admin/watches/events', { action: 'add', url: list.url, label: list.name }, 'Could not put it back.') : api.post('/api/admin/watches', { action: 'add', url: list.url, purpose: 'kosher' }, 'Could not put it back.')),
      'Could not put it back.',
      false,
    )
  const plain = 'inline-flex min-h-10 cursor-pointer items-center rounded-[10px] border border-slate-300 bg-white px-4 text-[0.875rem] font-semibold disabled:opacity-60'
  return (
    <div className="flex flex-col gap-3" data-testid="one-list">
      <AdminBack back={{ label: 'Lists', onClick: () => onBack(removed) }} title={list.name} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="m-0 min-w-0 flex-1 text-[0.875rem] text-slate-600">
          {list.bad && <span className="font-semibold text-amber-800">{list.status} · </span>}
          <a href={list.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
            {shortAddress(list.url)}
          </a>
        </p>
        {removed ? (
          <span className="flex items-center gap-3 text-[0.875rem] text-slate-600" data-testid="list-removed">
            Removed
            <button type="button" disabled={busy} onClick={() => void undo()} className={`${plain} text-primary`}>
              Undo
            </button>
          </span>
        ) : (
          <button type="button" disabled={busy} onClick={() => void remove()} className={`${plain} text-red-700`}>
            {busy ? 'Removing…' : 'Remove'}
          </button>
        )}
      </div>
      {error && <p className="m-0 text-sm text-red-700">{error}</p>}
    </div>
  )
}
