'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CategoryConfig } from '@/lib/categories'
import { useCommunitySlug } from '@/lib/communityContext'
import { kindOfPage } from '@/lib/placeDraft'
import { isCalendarAddress, readGiven, splitGiven } from '@/lib/placeDraftGiven'
import type { GivenLook } from '@/lib/placeDraftRun'
import { useAdminApi } from './useAdminApi'
import { ADMIN_SEARCH, AdminSwitch } from './AdminUI'
import { ADMIN_PRIMARY, AdminList, DoneTick, ListRow } from './AdminList'

// The guide adds it (boards M2 and M3, Dec 24, after N2's choice): a
// place (its website, a Maps link or its name), a list of places or a
// calendar, and the site does the rest (/api/admin/drafts,
// placeDraftRun.ts). A green line says what it's taken for before it's
// sent; "Anything we should know?" is kept with the draft for To do.
// What was added today stays under the form, saying where each one is:
// reading, ready to check in To do, or why not. Sending never waits on
// the reading.

type Why = 'empty' | 'not-found' | 'maps-link' | 'wont-open' | 'closed' | 'cant-ask' | 'listed' | 'waiting' | 'which-page' | 'failed' | 'late' | 'calendar' | 'have-list' | 'no-events'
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
  'have-list': 'Already added',
  'no-events': 'This guide has no page for events',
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

/** What's said of a look, and whether it's a warning. */
export function lookLine(look: GivenLook): { name: string; line?: string; warn?: boolean } {
  if (look.kind === 'calendar') return { name: 'A calendar', line: 'Its events will be in To do' }
  // A list told by the reader and not by a count of its addresses has no
  // count to give, and a count of addresses is only about right.
  if (look.kind === 'list') return { name: look.about > 1 ? `A list of about ${look.about} places` : 'A list of places', line: look.name || undefined }
  if (look.kind === 'wont-open') return { name: 'That website wouldn’t open', warn: true }
  return { name: 'A place', line: look.by === 'name' ? 'We’ll look for it on Google Maps' : look.by === 'maps' ? 'From its Google Maps link' : look.name || undefined }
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
const GIVE = 'A name, or a link to a place or a list'

export default function AddGiven({ token, categories, onFillIn }: { token: string; categories: readonly CategoryConfig[]; /** Fill it in yourself, under the box. */ onFillIn?: () => void }) {
  const api = useAdminApi(token)
  const community = useCommunitySlug()
  const [text, setText] = useState('')
  // A list given: whether it's read again each night, or only now.
  const [follow, setFollow] = useState(true)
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
  async function sendOne(given: string, at: number, { page, once }: { page?: string; once?: boolean } = {}) {
    try {
      const got = await api.post<{ state: Sent['state']; name?: string; id?: string; given?: string; turnedOn?: string }>('/api/admin/drafts', { given, ...(page ? { page } : {}), ...(once ? { once } : {}) })
      set(at, { state: got.state, name: got.name, id: got.id, ...(got.given ? { key: got.given } : {}), ...(got.turnedOn ? { turnedOn: got.turnedOn } : {}) })
    } catch {
      set(at, { state: 'failed' })
    }
  }
  async function send() {
    const lines = splitGiven(text)
    if (!lines.length) return
    const once = look?.kind === 'list' && !follow
    setText('')
    setFollow(true)
    setOpened(null)
    const start = Date.now()
    const rows = lines.map((given, i): Sent => ({ given, state: 'finding', at: start + i }))
    setSent((list) => [...rows.slice().reverse(), ...list])
    // One at a time: each asks Google and may draw a page.
    for (const r of rows) await sendOne(r.given, r.at, { once })
  }
  function pick(s: Sent, page: string) {
    set(s.at, { state: 'finding' })
    void sendOne(s.given, s.at, { page })
  }

  const pages = categories.filter((c) => kindOfPage(c))
  return (
    <section aria-label="Have the guide add it" className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-4 md:grid md:grid-cols-[1fr_auto] md:gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <label className={ADMIN_SEARCH}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={GIVE} aria-label={GIVE} autoFocus autoComplete="off" autoCapitalize="off" className="min-w-0 flex-1 border-0 bg-transparent outline-none placeholder:text-slate-600" />
        </label>
        {(looking || look) && (
          <div className="md:order-last md:col-span-2">
            <AdminList label="What it is">
              {look ? <LookRow look={look} /> : <ListRow name={<span data-testid="add-looking">Reading…</span>} lead={<Spinner />} />}
              {look?.kind === 'list' && (
                <ListRow name="Tell me when this list changes" line="A new place on it, or one taken off, comes to To do" right={<AdminSwitch checked={follow} onChange={setFollow} label="Tell me when this list changes" />} />
              )}
            </AdminList>
          </div>
        )}
        <button type="submit" disabled={!text.trim()} className={ADMIN_PRIMARY}>
          Add it
        </button>
      </form>
      {onFillIn && (
        <button type="button" onClick={onFillIn} className="min-h-11 cursor-pointer self-center px-2 text-[0.9375rem] font-semibold text-primary md:-ml-2 md:self-start">
          Fill it in yourself
        </button>
      )}
      {sent.length > 0 && (
        <AdminList title="Added today">
          {sent.map((s) => (
            <div key={s.at} data-testid="sent-row" data-state={s.state}>
              <SentRow s={s} now={now} community={community} pages={pages} onPick={(page) => pick(s, page)} />
            </div>
          ))}
        </AdminList>
      )}
    </section>
  )
}

const Spinner = () => <span aria-hidden="true" className="size-6 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" />

/** What the thing typed is taken for, before it's sent. */
function LookRow({ look }: { look: GivenLook }) {
  const { name, line, warn } = lookLine(look)
  return (
    <div data-testid="add-look" data-kind={look.kind} role="status">
      <ListRow name={name} line={line} warn={warn} lead={warn ? undefined : <DoneTick />} />
    </div>
  )
}

function SentRow({ s, now, community, pages, onPick }: { s: Sent; now: number; community: string; pages: readonly CategoryConfig[]; onPick: (page: string) => void }) {
  // A list is still being worked through for a few minutes after it's given.
  const listBusy = s.state === 'list' && now - s.at < LATE_MS
  const busy = s.state === 'finding' || s.state === 'reading' || s.state === 'late' || listBusy
  const ready = s.state === 'ready' || (s.state === 'list' && !!s.found) || s.state === 'calendar'
  const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} in To do`
  const line =
    s.state === 'finding' ? 'Finding it' : s.state === 'reading' ? 'Reading' : s.state === 'ready' ? (s.look ? `Ready to check · ${s.look} to look at` : 'Ready to check') : s.state === 'list' ? (s.found ? (listBusy ? `Reading the list · ${places(s.found)}` : places(s.found)) : listBusy ? 'Reading the list' : 'No new places on it') : sentLine(s)
  const href =
    s.state === 'list' && s.found ? `/${community}/admin` : (s.state === 'ready' || s.state === 'waiting') && s.id ? `/${community}/admin?open=${s.id}` : s.state === 'listed' && s.id ? `/${community}/admin/places?place=${s.id}` : undefined
  return (
    <>
      <ListRow href={href} name={s.name || s.given} line={ready ? <span className="text-green-700">{line}</span> : line} warn={!busy && !ready} lead={busy ? <Spinner /> : ready ? <DoneTick /> : undefined} />
      {s.state === 'which-page' && (
        <div className="flex flex-wrap gap-2 px-4 pb-3" role="group" aria-label="Which page is it for?">
          {pages.map((c) => (
            <button key={c.id} type="button" onClick={() => onPick(c.id)} className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-slate-300 bg-white px-4 text-[0.875rem] font-semibold text-slate-900 hover:bg-slate-50">
              {c.label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
