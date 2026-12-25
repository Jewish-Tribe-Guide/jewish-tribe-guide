'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { CategoryConfig } from '@/lib/categories'
import { useCommunitySlug } from '@/lib/communityContext'
import { kindOfPage } from '@/lib/placeDraft'
import { isCalendarAddress, readGiven, splitGiven } from '@/lib/placeDraftGiven'
import type { GivenLook } from '@/lib/placeDraftRun'
import { useAdminApi } from './useAdminApi'
import { ADMIN_CARD, ADMIN_SEARCH, adminInputClass } from './AdminUI'

// The guide adds it (boards M2 and M3, Dec 24, after N2's choice): a
// place (its website, a Maps link or its name), a list of places or a
// calendar, and the site does the rest (/api/admin/drafts,
// placeDraftRun.ts). A green line says what it's taken for before it's
// sent; "Anything we should know?" is kept with the draft for To do.
// What was added today stays under the form, saying where each one is:
// reading, ready to check in To do, or why not. Sending never waits on
// the reading.

type Why = 'empty' | 'not-found' | 'maps-link' | 'wont-open' | 'closed' | 'cant-ask' | 'listed' | 'waiting' | 'which-page' | 'failed' | 'late' | 'calendar' | 'list-added' | 'have-list' | 'no-events' | 'list-file'
/** `list`: a list of places being read, each place a draft of its own;
 *  `key`, the list's address as its drafts carry it, and `found`, how many
 *  have arrived. */
export type Sent = { given: string; state: 'finding' | 'reading' | 'ready' | 'list' | Why; name?: string; id?: string; look?: number; key?: string; found?: number; turnedOn?: string; at: number }
type DraftRow = { id: string; given: string; name: string; look: number; at: string }

/** What each ending says, in a few words. */
export const WHY: Record<Why, string> = {
  empty: 'Nothing to read',
  'not-found': 'Not found on Google Maps',
  'maps-link': 'That link names no place',
  'wont-open': 'That website wouldn’t open',
  closed: 'Google says it has closed for good',
  'cant-ask': 'Google isn’t answering. Try again',
  listed: 'Already in the guide',
  waiting: 'Already waiting in To do',
  'which-page': 'Which page is it for?',
  failed: 'Couldn’t send it. Try again',
  late: 'Still reading. It will be in To do when it’s done',
  calendar: 'Added. Its events will be in To do',
  'list-added': 'Added. New places on it will be in To do',
  'have-list': 'Already added',
  'no-events': 'This guide has no page for events',
  'list-file': 'Its list is a file. The guide can’t read that here yet',
}

/** An ending's words. A calendar that switched the guide's hidden page of
 *  events on says so: a page went on the site, and the admin should know. */
export const sentLine = (s: Pick<Sent, 'state' | 'turnedOn'>): string => (s.state === 'calendar' && s.turnedOn ? `${WHY.calendar}. The ${s.turnedOn} page is on now` : WHY[s.state as Why])

/** How long a reading is shown as reading before it's said to be late:
 *  the route gives it four minutes, then files what Google gave. */
export const LATE_MS = 6 * 60_000
const POLL_MS = 10_000
const KEPT = (community: string) => `add-given:${community}`

/** The sent list with the drafts that have arrived: a reading whose draft
 *  is in To do is ready; one out too long is late; and a draft from
 *  earlier today, sent before this screen opened, is listed as ready. */
export function withDrafts(sent: readonly Sent[], drafts: readonly DraftRow[], now: number): Sent[] {
  const taken = new Set<string>()
  const out = sent.map((s) => {
    // A list: every draft filed under it since it was given.
    if (s.state === 'list') {
      const its = drafts.filter((x) => x.given === s.key && Date.parse(x.at) >= s.at - 5_000)
      for (const x of its) taken.add(x.id)
      return { ...s, found: its.length }
    }
    if (s.state !== 'reading' && s.state !== 'late' && s.state !== 'ready') return s
    const d = drafts.find((x) => !taken.has(x.id) && (x.id === s.id || (!s.id && x.given === s.given && Date.parse(x.at) >= s.at - 5_000)))
    if (d) {
      taken.add(d.id)
      return { ...s, state: 'ready' as const, id: d.id, name: d.name || s.name, look: d.look }
    }
    // A ready one no longer waiting was approved or left: it's done here.
    if (s.state === 'ready') return null
    return now - s.at > LATE_MS ? { ...s, state: 'late' as const } : s
  })
  const day = new Date(now).toDateString()
  const earlier = drafts.filter((d) => !taken.has(d.id) && new Date(d.at).toDateString() === day).map((d): Sent => ({ given: d.given, state: 'ready', id: d.id, name: d.name, look: d.look, at: Date.parse(d.at) }))
  return [...out.filter((s): s is Sent => !!s), ...earlier].sort((a, b) => b.at - a.at)
}

/** What the green line says for a look, and whether it's a warning. */
export function lookLine(look: GivenLook): { kind: string; what: string; warn?: boolean } {
  if (look.kind === 'calendar') return { kind: 'A calendar', what: 'Its events will be in To do' }
  // A list told by the reader and not by a count of its addresses has no count to give.
  if (look.kind === 'list') return { kind: 'A list of places', what: look.about > 1 ? `${look.name} · about ${look.about} places` : look.name }
  if (look.kind === 'wont-open') return { kind: 'That website wouldn’t open', what: '', warn: true }
  return { kind: 'A place', what: look.by === 'name' ? 'We’ll look for it on Google Maps' : look.by === 'maps' ? 'From its Google Maps link' : (look.name ?? '') }
}

/** What can be said of a thing typed without opening anything: a name or
 *  a Maps link is a place, a calendar is known by its address. Null for a
 *  website, which has to be opened to tell a list from a place. */
export function lookWithoutOpening(text: string): GivenLook | null {
  const given = readGiven(text)
  if (!given) return null
  if (given.kind !== 'website') return { kind: 'place', by: given.kind }
  return isCalendarAddress(given.url) ? { kind: 'calendar' } : null
}

const LOOK_AFTER_MS = 600

export default function AddGiven({ token, categories }: { token: string; categories: readonly CategoryConfig[] }) {
  const api = useAdminApi(token)
  const community = useCommunitySlug()
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  // What a website typed was opened and taken for; a name, a Maps link
  // and a calendar are said without asking (lookWithoutOpening).
  const [opened, setOpened] = useState<{ of: string; look: GivenLook | null } | null>(null)
  const one = splitGiven(text).length === 1 ? text.trim() : ''
  const plain = one ? lookWithoutOpening(one) : null
  const looking = !!one && !plain && opened?.of !== one
  const look = plain ?? (opened?.of === one ? opened.look : null)
  // What was being read when the screen was last open (this tab's).
  const [sent, setSent] = useState<Sent[]>(() => {
    try {
      const kept = JSON.parse(window.sessionStorage.getItem(KEPT(community)) ?? '[]') as Sent[]
      return Array.isArray(kept) ? kept.filter((s) => s && typeof s.given === 'string') : []
    } catch {
      return []
    }
  })
  const loaded = useRef(false)
  // The time as of the last look, for what's still being read.
  const [now, setNow] = useState(() => Date.now())

  // What's arrived in To do since.
  const refresh = useCallback(async () => {
    const got = await api.get<{ drafts: DraftRow[] }>('/api/admin/drafts').catch(() => null)
    const at = Date.now()
    setNow(at)
    if (got) setSent((list) => withDrafts(list, got.drafts, at))
  }, [api])
  useEffect(() => {
    if (loaded.current) return
    loaded.current = true
    void refresh()
  }, [refresh])
  useEffect(() => {
    try {
      window.sessionStorage.setItem(KEPT(community), JSON.stringify(sent.filter((s) => s.state === 'reading' || s.state === 'late' || s.state === 'list')))
    } catch {
      /* private mode */
    }
  }, [sent, community])
  // A list's places go on arriving for about four minutes.
  const reading = sent.some((s) => s.state === 'reading' || s.state === 'late' || (s.state === 'list' && now - s.at < LATE_MS))
  useEffect(() => {
    if (!reading) return
    const t = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(t)
  }, [reading, refresh])

  // A website is opened once the typing stops, to say a list from a place.
  useEffect(() => {
    if (!one || lookWithoutOpening(one) || !readGiven(one)) return
    let stale = false
    const t = window.setTimeout(async () => {
      const got = await api.post<{ look: GivenLook | null }>('/api/admin/drafts', { given: one, look: true }).catch(() => null)
      if (!stale) setOpened({ of: one, look: got?.look ?? null })
    }, LOOK_AFTER_MS)
    return () => {
      stale = true
      window.clearTimeout(t)
    }
  }, [one, api])

  const set = (at: number, next: Partial<Sent>) => setSent((list) => list.map((s) => (s.at === at ? { ...s, ...next } : s)))
  async function sendOne(given: string, at: number, page?: string, said?: string) {
    try {
      const got = await api.post<{ state: Sent['state']; name?: string; id?: string; given?: string; turnedOn?: string }>('/api/admin/drafts', { given, ...(page ? { page } : {}), ...(said ? { note: said } : {}) })
      set(at, { state: got.state, name: got.name, id: got.id, ...(got.given ? { key: got.given } : {}), ...(got.turnedOn ? { turnedOn: got.turnedOn } : {}) })
    } catch {
      set(at, { state: 'failed' })
    }
  }
  async function send() {
    const lines = splitGiven(text)
    if (!lines.length) return
    const said = note.trim()
    setText('')
    setNote('')
    setOpened(null)
    const start = Date.now()
    const rows = lines.map((given, i): Sent => ({ given, state: 'finding', at: start + i }))
    setSent((list) => [...rows.slice().reverse(), ...list])
    // One at a time: each asks Google and may draw a page.
    for (const r of rows) await sendOne(r.given, r.at, undefined, said)
  }
  function pick(s: Sent, page: string) {
    set(s.at, { state: 'finding' })
    void sendOne(s.given, s.at, page)
  }

  const pages = categories.filter((c) => kindOfPage(c))
  return (
    <section aria-label="Have the guide add it" className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <div className="flex flex-col gap-3">
          <Numbered n={1} htmlFor="add-given">
            What is it?
          </Numbered>
          <label className={ADMIN_SEARCH}>
            <input id="add-given" value={text} onChange={(e) => setText(e.target.value)} placeholder="A website, a Google Maps link, or a name" autoComplete="off" autoCapitalize="off" className="min-w-0 flex-1 border-0 bg-transparent outline-none" />
          </label>
          {look && <LookLine look={look} />}
          {looking && (
            <p data-testid="add-looking" className="m-0 flex items-center gap-2.5 px-1 text-[0.875rem] text-slate-600">
              <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" />
              Opening it
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Numbered n={2} htmlFor="add-note">
            Anything we should know?
          </Numbered>
          <textarea id="add-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} placeholder="Optional. It’s kept with the draft in To do" className={`${adminInputClass} resize-none`} />
        </div>
        {/* A phone: the button across, its line under it (the user, Dec
            24); a computer: the two side by side (board M2). */}
        <div data-testid="add-send" className="flex flex-col gap-2.5 md:flex-row md:items-center md:gap-4">
          <button type="submit" disabled={!text.trim()} className="inline-flex h-12 w-full shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-[0.9375rem] font-bold text-white disabled:cursor-default disabled:bg-slate-300 md:w-auto">
            Add it
          </button>
          <p className="m-0 min-w-0 text-center text-[0.875rem] text-slate-600 md:flex-1 md:text-left">It becomes a draft in To do. Nothing goes on the site until you approve it.</p>
        </div>
      </form>
      {sent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h2 className="m-0 px-1 text-[0.8125rem] font-medium text-slate-500">Added today</h2>
          <ul className={`${ADMIN_CARD} m-0 list-none divide-y divide-slate-200 p-0`}>
            {sent.map((s) => (
              <li key={s.at} data-testid="sent-row" data-state={s.state}>
                <SentRow s={s} now={now} community={community} pages={pages} onPick={(page) => pick(s, page)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** A step's number and its question, the label of its box. */
function Numbered({ n, htmlFor, children }: { n: number; htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="flex items-center gap-2.5 text-[1rem] font-bold text-slate-900">
      <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[0.8125rem] font-bold text-white">
        {n}
      </span>
      {children}
    </label>
  )
}

/** What the thing typed is taken for, before it's sent. */
function LookLine({ look }: { look: GivenLook }) {
  const line = lookLine(look)
  return (
    <p data-testid="add-look" data-kind={look.kind} role="status" className={`m-0 flex items-center gap-2.5 rounded-xl px-4 py-3 text-[0.90625rem] ${line.warn ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
      {!line.warn && (
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
      <span className="min-w-0">
        <span className="font-semibold">{line.kind}</span>
        {line.what && <span className="font-medium text-emerald-900"> · {line.what}</span>}
      </span>
    </p>
  )
}

function SentRow({ s, now, community, pages, onPick }: { s: Sent; now: number; community: string; pages: readonly CategoryConfig[]; onPick: (page: string) => void }) {
  // A list is still being worked through for a few minutes after it's given.
  const listBusy = s.state === 'list' && now - s.at < LATE_MS
  const busy = s.state === 'finding' || s.state === 'reading' || s.state === 'late' || listBusy
  const ready = s.state === 'ready' || (s.state === 'list' && !!s.found) || s.state === 'calendar' || s.state === 'list-added'
  const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} in To do`
  const line =
    s.state === 'finding' ? 'Finding it' : s.state === 'reading' ? 'Reading' : s.state === 'ready' ? (s.look ? `Ready to check · ${s.look} to look at` : 'Ready to check') : s.state === 'list' ? (s.found ? (listBusy ? `Reading the list · ${places(s.found)}` : places(s.found)) : listBusy ? 'Reading the list' : 'No new places on it') : sentLine(s)
  const body = (
    <>
      {busy ? (
        <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" />
      ) : (
        <span aria-hidden="true" className={`mx-1 size-2 shrink-0 rounded-full ${ready ? 'bg-primary' : 'bg-amber-700'}`} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-semibold text-slate-900">{s.name || s.given}</span>
        <span className={`block text-[0.8125rem] ${ready ? 'font-semibold text-primary' : busy ? 'text-slate-600' : 'font-semibold text-amber-800'}`}>{line}</span>
      </span>
    </>
  )
  const row = 'flex min-h-14 items-center gap-3 px-4 py-2.5'
  if (s.state === 'list' && s.found) {
    return (
      <Link href={`/${community}/admin`} className={`${row} hover:bg-slate-50`}>
        {body}
      </Link>
    )
  }
  if ((s.state === 'ready' || s.state === 'waiting') && s.id) {
    return (
      <Link href={`/${community}/admin?open=${s.id}`} className={`${row} hover:bg-slate-50`}>
        {body}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-slate-400">
          <path d="M6 3l5 5-5 5" />
        </svg>
      </Link>
    )
  }
  if (s.state === 'listed' && s.id) {
    return (
      <Link href={`/${community}/admin/places?place=${s.id}`} className={`${row} hover:bg-slate-50`}>
        {body}
      </Link>
    )
  }
  return (
    <div className="flex flex-col">
      <div className={row}>{body}</div>
      {s.state === 'which-page' && (
        <div className="flex flex-wrap gap-2 px-4 pb-3" role="group" aria-label="Which page is it for?">
          {pages.map((c) => (
            <button key={c.id} type="button" onClick={() => onPick(c.id)} className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-slate-300 bg-white px-4 text-[0.875rem] font-semibold text-slate-900 hover:bg-slate-50">
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
