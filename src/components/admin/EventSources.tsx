'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { PlusIcon } from '@/components/icons'
import { shortDay } from '@/lib/watchList'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import type { EventsNewsletterLine, EventsSourceLine } from '@/app/api/admin/watches/events/route'
import { sourceFieldClass } from './AdminUI'
import { FIELD_BUTTON } from './useSourceFields'
import IconAction from './IconAction'
import { useAdminApi } from './useAdminApi'

// ── The Events job's sources (boards V2d, V2e, V2f, Dec 6) ──────────────────
// Each calendar or events page the watch reads, as its own row: its name
// (its page's title, which Edit changes), its address, what kind of page it
// is and when it was last read, with Read now, Edit and Remove. The sources
// are the watch's own, not a place's: a shul's, a school's or a city's.
// "+ Add a source" asks for the address alone, reads the page and says how
// many events coming up it found before anything is added.
//
// Each newsletter read for events is a source too (board N6d, Dec 7): its
// name, "Email · read Dec 7", and only ✕, which stops it being read for
// events and nothing else (a shul's newsletter keeps its shul; an
// events-only one is gone). We don't keep the email to read again, and its
// place is changed on the place, so no ↻ or ✎. "+ Add a source" takes a
// newsletter's email address as well as a page's.

export const EVENTS_PATH = '/api/admin/watches/events'

/** "bzbi.org/events": the address as a person would say it. */
export function shortAddress(url: string): string {
  try {
    const u = new URL(url)
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`
  } catch {
    return url
  }
}

/** "bzbi.org/events · calendar · read Dec 6", or what went wrong. */
export function sourceLine(s: EventsSourceLine): { text: string; bad: boolean } {
  if (s.lastError) return { text: `${shortAddress(s.url)} · ${s.lastError}`, bad: true }
  return { text: [shortAddress(s.url), s.read, s.lastRunAt && `read ${shortDay(s.lastRunAt)}`].filter(Boolean).join(' · '), bad: false }
}

/** An email address, typed where a page's address goes. */
export const isEmailAddress = (s: string) => /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(s.trim())

/** "Email · read Dec 7". */
export const newsletterLine = (n: Pick<EventsNewsletterLine, 'readAt'>) => ['Email', n.readAt && `read ${shortDay(n.readAt)}`].filter(Boolean).join(' · ')

/** The icons' places, so each ✕ sits under the one above (N6d). */
const Slot = () => <span aria-hidden className="h-8 w-8 shrink-0" />

const button = FIELD_BUTTON
const primary = `${button} border border-primary bg-primary text-white`
const secondary = `${button} border border-slate-300 bg-white text-slate-900`

type Preview = { state: 'reading' } | { state: 'found'; url: string; title: string; found: number } | { state: 'failed'; error: string }

/** Add a source (V2e, V2f): the address, then what reading it found. */
function AddSource({ token, onAdded, onClose }: { token: string; onAdded: () => Promise<void>; onClose: () => void }) {
  const api = useAdminApi(token)
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [read, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const email = isEmailAddress(url)

  // Read the page once the address stops changing.
  useEffect(() => {
    const address = url.trim()
    if (!/\w\.\w/.test(address) || isEmailAddress(address)) return
    const t = setTimeout(() => {
      asked.current = address
      setPreview({ state: 'reading' })
      api
        .post<{ ok: boolean; url: string; title: string; found: number }>(EVENTS_PATH, { action: 'preview', url: address }, 'Couldn’t read that page.')
        .then((r) => asked.current === address && setPreview({ state: 'found', url: r.url, title: r.title, found: r.found }))
        .catch((err) => asked.current === address && setPreview({ state: 'failed', error: err instanceof Error ? err.message : 'Couldn’t read that page.' }))
    }, 700)
    return () => clearTimeout(t)
  }, [url, api])

  async function add() {
    setBusy(true)
    setError(null)
    try {
      if (email) await api.post(EVENTS_PATH, { action: 'add-email', address: url.trim() }, 'Could not add it.')
      else await api.post(EVENTS_PATH, { action: 'add', url: url.trim(), ...(read?.state === 'found' ? { label: read.title } : {}) }, 'Could not add it.')
      await onAdded()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add it.')
      setBusy(false)
    }
  }

  // Nothing read for something that isn't an address yet.
  const preview = /\w\.\w/.test(url.trim()) && !email ? read : null
  const found = email || (preview?.state === 'found' && preview.found > 0)
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="add-source-title"
      className="m-auto w-[min(520px,calc(100vw-32px))] rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-900/40"
      data-testid="add-source"
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (email || preview?.state === 'found') void add()
        }}
      >
        <h2 id="add-source-title" className="m-0 text-xl font-bold text-slate-900">Add a source</h2>
        <label className="flex flex-col gap-1.5 text-[0.9375rem] font-semibold text-slate-900">
          Address
          <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="their calendar, events page or newsletter’s email" inputMode="url" autoCapitalize="none" autoCorrect="off" className={sourceFieldClass} data-testid="source-address" />
        </label>
        {email && (
          <p className="m-0 rounded-lg bg-slate-100 px-3.5 py-3 text-[0.9375rem] text-slate-800" data-testid="source-found" aria-live="polite">
            <strong>A newsletter.</strong> Each email is read for events as it comes.
          </p>
        )}
        {preview && (
          <p className="m-0 rounded-lg bg-slate-100 px-3.5 py-3 text-[0.9375rem] text-slate-800" data-testid="source-found" aria-live="polite">
            {preview.state === 'reading' ? (
              'Reading the page…'
            ) : preview.state === 'failed' ? (
              preview.error
            ) : found ? (
              <>
                <strong>Found {preview.found} event{preview.found === 1 ? '' : 's'} coming up</strong> on this page. They’d go to To do.
              </>
            ) : (
              <>
                <strong>No events found here.</strong> Try the page that lists their events.
              </>
            )}
          </p>
        )}
        {error && <p className="m-0 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={() => dialog.current?.close()} className={secondary}>
            Cancel
          </button>
          <button type="submit" disabled={busy || (!email && preview?.state !== 'found')} className={found ? primary : secondary}>
            {busy ? 'Adding…' : 'Add'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function Rename({ start, busy, onDone, onCancel }: { start: string; busy: boolean; onDone: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(start)
  return (
    <form
      className="flex flex-col gap-2 px-4 pb-3"
      onSubmit={(e) => {
        e.preventDefault()
        onDone(name.trim())
      }}
    >
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Its name" className={sourceFieldClass} data-testid="source-name" />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !name.trim()} className={primary}>
          Done
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className={secondary}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export default function EventSources({ token, onChanged }: { token: string; onChanged?: () => unknown }) {
  const api = useAdminApi(token)
  const [sources, setSources] = useState<EventsSourceLine[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removed, setRemoved] = useState<EventsSourceLine[]>([])
  const [newsletters, setNewsletters] = useState<EventsNewsletterLine[]>([])
  const [stopped, setStopped] = useState<EventsNewsletterLine[]>([])

  // Kept the same between renders: useLoadOnMount loads again whenever the
  // function it's given changes, so a new one each render loaded forever.
  const load = useCallback(async () => {
    try {
      const r = await api.get<{ sources: EventsSourceLine[]; newsletters?: EventsNewsletterLine[] }>(EVENTS_PATH, 'Couldn’t load the sources.')
      setSources(r.sources)
      setNewsletters(r.newsletters ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t load the sources.')
    }
  }, [api])
  useLoadOnMount(load)

  async function run(id: string, what: () => Promise<void>, failed: string) {
    setBusy(id)
    setError(null)
    try {
      await what()
      await Promise.all([load(), onChanged?.()])
    } catch (err) {
      setError(err instanceof Error ? err.message : failed)
    } finally {
      setBusy(null)
    }
  }
  const readNow = (s: EventsSourceLine) => run(s.id, async () => void (await api.post('/api/admin/watches', { action: 'check', id: s.id }, 'Couldn’t read it.')), 'Couldn’t read it.')
  const rename = (s: EventsSourceLine, label: string) =>
    run(s.id, async () => {
      if (label !== s.label) await api.post(EVENTS_PATH, { action: 'rename', id: s.id, label }, 'Couldn’t rename it.')
      setEditing(null)
    }, 'Couldn’t rename it.')
  const remove = (s: EventsSourceLine) =>
    run(s.id, async () => {
      await api.post('/api/admin/watches', { action: 'remove', id: s.id }, 'Couldn’t remove it.')
      setRemoved((r) => [...r, s])
    }, 'Couldn’t remove it.')
  const undo = (s: EventsSourceLine) =>
    run(s.id, async () => {
      await api.post(EVENTS_PATH, { action: 'add', url: s.url, label: s.label }, 'Couldn’t put it back.')
      setRemoved((r) => r.filter((x) => x !== s))
    }, 'Couldn’t put it back.')

  // ✕ on a newsletter: a place's stops being read for events, an
  // events-only one is removed. Undo puts either back.
  const stop = (n: EventsNewsletterLine) =>
    run(n.id, async () => {
      await api.post('/api/admin/watches', { action: n.eventsOnly ? 'remove' : 'events-off', id: n.id }, 'Couldn’t remove it.')
      setStopped((r) => [...r, n])
    }, 'Couldn’t remove it.')
  const restart = (n: EventsNewsletterLine) =>
    run(n.id, async () => {
      if (n.eventsOnly) await api.post(EVENTS_PATH, { action: 'add-email', address: n.address, label: n.label }, 'Couldn’t put it back.')
      else await api.post('/api/admin/watches', { action: 'events-on', id: n.id }, 'Couldn’t put it back.')
      setStopped((r) => r.filter((x) => x !== n))
    }, 'Couldn’t put it back.')

  if (sources === null) return error ? <p className="m-0 text-sm text-red-700">{error}</p> : <p className="m-0 text-sm text-muted">Loading…</p>
  const live = new Set(sources.map((s) => s.url))
  const rows = [...sources, ...removed.filter((r) => !live.has(r.url))]
  return (
    <section className="flex flex-col gap-2" data-testid="event-sources">
      <h2 className="m-0 px-0.5 text-[0.75rem] font-bold uppercase tracking-wide text-slate-700">Sources · {sources.length + newsletters.length}</h2>
      {rows.map((s) => {
        if (removed.includes(s)) {
          return (
            <div key={`removed-${s.url}`} className="flex min-h-[60px] items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-2" data-testid="event-source">
              <span className="flex-1 text-[0.9375rem] text-slate-500">
                <span className="font-semibold text-slate-700">{s.label}</span> removed
              </span>
              <button type="button" disabled={busy !== null} onClick={() => void undo(s)} className="min-h-10 cursor-pointer text-[0.9375rem] font-semibold text-primary">
                Undo
              </button>
            </div>
          )
        }
        const line = busy === s.id && editing !== s.id ? { text: 'Reading…', bad: false } : sourceLine(s)
        return (
          <div key={s.id} className="rounded-[10px] border border-slate-200 bg-white" data-testid="event-source">
            <div className="flex min-h-[60px] items-center gap-3 px-4 py-2">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-bold text-slate-900">{s.label}</span>
                <span className={`truncate text-[0.8125rem] ${line.bad ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>{line.text}</span>
              </span>
              {editing !== s.id && (
                <span className="flex items-center gap-1">
                  <IconAction kind="read" of={s.label} disabled={busy !== null} onClick={() => void readNow(s)} />
                  <IconAction kind="edit" of={s.label} disabled={busy !== null} onClick={() => setEditing(s.id)} />
                  <IconAction kind="remove" of={s.label} disabled={busy !== null} onClick={() => void remove(s)} />
                </span>
              )}
            </div>
            {editing === s.id && <Rename start={s.label} busy={busy === s.id} onDone={(name) => void rename(s, name)} onCancel={() => setEditing(null)} />}
          </div>
        )
      })}
      {[...newsletters, ...stopped.filter((n) => !newsletters.some((x) => x.address === n.address))].map((n) =>
        stopped.includes(n) ? (
          <div key={`stopped-${n.id}`} className="flex min-h-[60px] items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-2" data-testid="event-source">
            <span className="flex-1 text-[0.9375rem] text-slate-500">
              <span className="font-semibold text-slate-700">{n.label}</span> removed
            </span>
            <button type="button" disabled={busy !== null} onClick={() => void restart(n)} className="min-h-10 cursor-pointer text-[0.9375rem] font-semibold text-primary">
              Undo
            </button>
          </div>
        ) : (
          <div key={n.id} className="flex min-h-[60px] items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-2" data-testid="event-source">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-bold text-slate-900">{n.label}</span>
              <span className="truncate text-[0.8125rem] text-slate-600">{newsletterLine(n)}</span>
            </span>
            <span className="flex items-center gap-1">
              <Slot />
              <Slot />
              <IconAction kind="remove" of={n.label} disabled={busy !== null} onClick={() => void stop(n)} />
            </span>
          </div>
        ),
      )}
      <button type="button" onClick={() => setAdding(true)} className="flex min-h-[46px] cursor-pointer items-center gap-2 self-start px-1.5 text-left text-[0.9375rem] font-semibold text-primary">
        <PlusIcon className="h-4 w-4" /> Add a source
      </button>
      {error && <p className="m-0 text-sm text-red-700">{error}</p>}
      {adding && <AddSource token={token} onAdded={async () => void (await Promise.all([load(), onChanged?.()]))} onClose={() => setAdding(false)} />}
    </section>
  )
}
