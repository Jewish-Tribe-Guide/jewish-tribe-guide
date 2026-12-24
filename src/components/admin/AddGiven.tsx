'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { CategoryConfig } from '@/lib/categories'
import { useCommunitySlug } from '@/lib/communityContext'
import { kindOfPage } from '@/lib/placeDraft'
import { splitGiven } from '@/lib/placeDraftGiven'
import { useAdminApi } from './useAdminApi'
import { ADMIN_CARD, ADMIN_SEARCH } from './AdminUI'

// Add's one box (boards D1 and D2, Dec 24): a place (its website, a Maps
// link or its name), a list of places or a calendar, and the site does
// the rest (/api/admin/drafts, placeDraftRun.ts).
// What was sent stays under the box, saying where each one is: reading,
// ready to check in To do, or why not. Sending never waits on the reading.
//
// The box's look is Claude's pick of the boards, not yet the user's: the
// Add box was parked (docs/where-things-stand.md).

type Why = 'empty' | 'not-found' | 'maps-link' | 'wont-open' | 'closed' | 'cant-ask' | 'listed' | 'waiting' | 'which-page' | 'failed' | 'late' | 'calendar' | 'list-added' | 'have-list' | 'no-events'
/** `list`: a list of places being read, each place a draft of its own;
 *  `key`, the list's address as its drafts carry it, and `found`, how many
 *  have arrived. */
export type Sent = { given: string; state: 'finding' | 'reading' | 'ready' | 'list' | Why; name?: string; id?: string; look?: number; key?: string; found?: number; at: number }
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
}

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

export default function AddGiven({ token, categories }: { token: string; categories: readonly CategoryConfig[] }) {
  const api = useAdminApi(token)
  const community = useCommunitySlug()
  const [text, setText] = useState('')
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

  const set = (at: number, next: Partial<Sent>) => setSent((list) => list.map((s) => (s.at === at ? { ...s, ...next } : s)))
  async function sendOne(given: string, at: number, page?: string) {
    try {
      const got = await api.post<{ state: Sent['state']; name?: string; id?: string; given?: string }>('/api/admin/drafts', { given, ...(page ? { page } : {}) })
      set(at, { state: got.state, name: got.name, id: got.id, ...(got.given ? { key: got.given } : {}) })
    } catch {
      set(at, { state: 'failed' })
    }
  }
  async function send() {
    const lines = splitGiven(text)
    if (!lines.length) return
    setText('')
    const start = Date.now()
    const rows = lines.map((given, i): Sent => ({ given, state: 'finding', at: start + i }))
    setSent((list) => [...rows.slice().reverse(), ...list])
    // One at a time: each asks Google and may draw a page.
    for (const r of rows) await sendOne(r.given, r.at)
  }
  function pick(s: Sent, page: string) {
    set(s.at, { state: 'finding' })
    void sendOne(s.given, s.at, page)
  }

  const pages = categories.filter((c) => kindOfPage(c))
  return (
    <section aria-label="Add from a website or a name" className="flex flex-col gap-3">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <label className={`${ADMIN_SEARCH} min-w-0 flex-1`}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="A place, a list or a calendar" aria-label="A place, a list or a calendar" autoComplete="off" autoCapitalize="off" className="min-w-0 flex-1 border-0 bg-transparent outline-none" />
        </label>
        <button type="submit" aria-label="Send" disabled={!text.trim()} className="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary text-white disabled:cursor-default disabled:bg-slate-300">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M8 13V3M4 7l4-4 4 4" />
          </svg>
        </button>
      </form>
      {sent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h2 className="m-0 px-1 text-[0.8125rem] font-medium text-slate-500">Sent today</h2>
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

function SentRow({ s, now, community, pages, onPick }: { s: Sent; now: number; community: string; pages: readonly CategoryConfig[]; onPick: (page: string) => void }) {
  // A list is still being worked through for a few minutes after it's given.
  const listBusy = s.state === 'list' && now - s.at < LATE_MS
  const busy = s.state === 'finding' || s.state === 'reading' || s.state === 'late' || listBusy
  const ready = s.state === 'ready' || (s.state === 'list' && !!s.found) || s.state === 'calendar' || s.state === 'list-added'
  const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} in To do`
  const line =
    s.state === 'finding' ? 'Finding it' : s.state === 'reading' ? 'Reading' : s.state === 'ready' ? (s.look ? `Ready to check · ${s.look} to look at` : 'Ready to check') : s.state === 'list' ? (s.found ? (listBusy ? `Reading the list · ${places(s.found)}` : places(s.found)) : listBusy ? 'Reading the list' : 'No new places on it') : WHY[s.state]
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
