'use client'

import { useState } from 'react'
import { AdminBack, AdminEmpty } from './AdminUI'
import { AddButton, AdminList, ListRow } from './AdminList'
import type { AdminApi } from '@/lib/adminApi'

// Lists, in Settings (page E, board 11, Jan 2; in Places from Dec 24): the
// lists of places the site keeps reading. The user: "A list is a list
// of places", and a list being read "isn't a setting". Until then a list
// was added and removed on a Watches job's page (KosherLists); a
// community's admin has no Watches tab now.
//
// Lists: each one's name and the category its places are in.
// One list: its places, the list itself to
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
export type ReadList = { id: string; name: string; url: string; status: string; bad: boolean; places: number; page?: string; events?: boolean; /** One the site reads for every community, with the places matched to it: no one added it, so it has no Remove (the user, Jan 2: "so we can see all the lists the site reads"). */ ours?: readonly string[]; /** Rows of the list with no draft: not found, and taken for not somewhere to go. */ notFound?: readonly string[]; notToGo?: readonly string[]; /** Only a name on the list, and not looked for. */ notLooked?: readonly string[]; /** No longer certified, by the list. */ lapsed?: readonly string[]; /** Rows Google has as one place with another. */ together?: readonly string[]; /** On the list, and lost by the site. */ lost?: readonly string[]; /** A list of places that isn't a certifier's: its rows. */ named?: readonly { name: string; address?: string; phone?: string }[]; /** For none of the guide's categories. */ noPage?: readonly string[]; /** Past where the guide reaches. */ tooFar?: readonly string[] }

/** Names in a line, a long list's first dozen and how many more. */
const named = (names: readonly string[]) => (names.length > 14 ? `${names.slice(0, 12).join(', ')} and ${names.length - 12} more` : names.join(', '))

/** A list by its name, however it's written: the nightly job names it
 *  "Keystone-K" and a place's coverage "Keystone-K’s list". */
export const listKey = (name: string) => name.toLowerCase().replace(/[’']s\b/g, '').replace(/\b(kosher )?list\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** The lists added, each a row to its own screen. One is added in Add's
 *  box, as a place is (the user, Dec 24: "isn't it all just adding one
 *  link?"). */
export function ListsScreen({ lists, onOpen, onAdd, settings }: { lists: readonly ReadList[]; onOpen: (name: string) => void; onAdd: () => void; /** Settings' address, which opened it. */ settings: string }) {
  return (
    <div className="flex flex-col gap-4" data-testid="lists-screen">
      <AdminBack back={{ label: 'Settings', href: settings }} title="Lists" titleAside={<AddButton label="Add a list" onClick={onAdd} />} />
      {lists.length === 0 ? (
        <AdminEmpty>No lists yet.</AdminEmpty>
      ) : (
        <AdminList label="Lists added">
          {lists.map((l) => (
            <ListRow key={l.id} onClick={() => onOpen(l.name)} name={l.name} line={l.bad ? l.status : l.events ? 'Events' : l.page} warn={l.bad} />
          ))}
        </AdminList>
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
      () => (list.events ? api.post('/api/admin/watches/events', { action: 'add', url: list.url, label: list.name }, 'Could not put it back.') : api.post('/api/admin/watches', { action: 'add', url: list.url, purpose: 'kosher', ...(list.named ? { of: 'places' } : {}), label: list.name }, 'Could not put it back.')),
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
        {list.ours ? (
          <span className="text-[0.875rem] text-slate-600">Comes with the site</span>
        ) : removed ? (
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
      {/* What's on the list and not in the guide or To do, by name (the
          user, Dec 26: "Yes, show it"): about the list's places, said
          once, with nothing to press. */}
      {!!list.notFound?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-not-found">
          Not found: {named(list.notFound)}
        </p>
      )}
      {!!list.noPage?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-no-page">
          Not in any of your categories: {named(list.noPage)}
        </p>
      )}
      {!!list.tooFar?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-too-far">
          Too far away: {named(list.tooFar)}
        </p>
      )}
      {!!list.notToGo?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-not-to-go">
          Left out, not somewhere to go: {named(list.notToGo)}
        </p>
      )}
      {!!list.lost?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-lost">
          Also on the list, not added: {named(list.lost)}
        </p>
      )}
      {!!list.together?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-together">
          Added as one place: {named(list.together)}
        </p>
      )}
      {!!list.lapsed?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-lapsed">
          No longer certified, by the list: {named(list.lapsed)}
        </p>
      )}
      {!!list.notLooked?.length && (
        <p className="m-0 text-[0.8125rem] text-slate-500" data-testid="list-not-looked">
          Only a name on the list, not added: {named(list.notLooked)}
        </p>
      )}
      {error && <p className="m-0 text-sm text-red-700">{error}</p>}
    </div>
  )
}
