import type { CategoryField } from './categories'

// ── Two kinds of field an eruv has: its status and its map line (Nov 29) ──
// The user, Nov 29: "I'd rather it all just be one thing", so an eruv is a
// listing in the Eruv page like any place (tracker 110, step 2), and what
// only an eruv had became kinds of field any page can take:
//
// - Eruv status: where it's read from, a status page or the address its
//   status emails come from. Whether it's up is read from there (the eruv
//   watch), never typed in.
// - Map line: where its map file is, and what of it an admin chose to
//   leave off. The line itself is read from there (the map line watch).
//
// The field's value is what a person sets. What the watches read (the
// status, the line) is the site's own, kept beside it in the listing's
// state (`eruvRead`, `lineRead`: SITE_STATE_KEYS), so an edit can't roll a
// reading back.

/** Where an eruv's status is read from. */
export type EruvStatusValue = {
  /** Its status page. */
  page?: string
  /** The address its status emails come from, when it has no page. */
  email?: string
  /** Whether its page says up or down with a date (not just "up"). */
  dated?: boolean
  /** On the site, in place of `email`: its status comes by email. The
   *  address is an admin's (publicEruvStatus). */
  emailed?: true
  /** Up or down as a visitor said it, approved by an admin (board G2,
   *  Nov 30). It stands until the eruv posts something new (eruvStore). */
  said?: EruvSaid
}

/** A visitor's word on whether the eruv is up, and when the site took it. */
export type EruvSaid = { status: 'up' | 'down'; at: string }

/** Where an eruv's map is, and what of it shows. */
export type MapLineValue = {
  url: string
  /** Parts of the file left off the map, by name. */
  leaveOut?: string[]
  /** The file's markers (points) left off. */
  hidePoints?: boolean
  /** Visitors' notes at a spot on the map (board G3, Nov 30), each approved
   *  by an admin. One shows until an admin clears it or the eruv's own map
   *  changes after it (eruvLines.savedMap). */
  notes?: MapNote[]
}

/** A visitor's word on something wrong at one spot, and when the site took it. */
export type MapNote = { at: [number, number]; text: string; on: string }

const MAX_NOTES = 20

const text = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)

/** An eruv status field's value as stored or sent, or null with nothing to
 *  read it from. */
export function readEruvStatus(raw: unknown): EruvStatusValue | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const page = text(r.page, 600)
  const email = text(r.email, 200)?.toLowerCase()
  const emailed = !email && r.emailed === true
  const said = readSaid(r.said)
  if (!page && !email && !emailed && !said) return null
  return { ...(page && { page }), ...(email && { email }), ...(emailed && { emailed: true as const }), ...(r.dated === true && { dated: true }), ...(said && { said }) }
}

function readSaid(raw: unknown): EruvSaid | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if ((r.status !== 'up' && r.status !== 'down') || typeof r.at !== 'string' || Number.isNaN(Date.parse(r.at))) return null
  return { status: r.status, at: r.at }
}

/** A status field's value as the site shows it: the address its emails come
 *  from is an admin's, so it says only that they come by email. */
export function publicEruvStatus(raw: unknown): EruvStatusValue | null {
  const v = readEruvStatus(raw)
  if (!v?.email) return v
  const { email: _email, ...rest } = v
  return { ...rest, emailed: true }
}

/** What a visitor's edit makes of a status field: where it's read from
 *  stays what the listing has (a visitor never changes it, and never sees
 *  the email address), and only their Up or Down is theirs, timed by the
 *  site when it's new. */
export function visitorEruvStatus(stored: unknown, sent: unknown, now: string): EruvStatusValue | null {
  const was = readEruvStatus(stored)
  const said = readEruvStatus(sent)?.said
  const { said: wasSaid, ...source } = was ?? {}
  const same = !!said && !!wasSaid && said.status === wasSaid.status && said.at === wasSaid.at
  return readEruvStatus({ ...source, ...(said && { said: same ? wasSaid : { status: said.status, at: now } }) })
}

/** The same on approval, against the listing as it is then: where it's read
 *  from is the listing's, the Up or Down (already timed) the edit's. */
export function keepStatusSource(stored: unknown, sent: unknown): EruvStatusValue | null {
  const { said: _was, ...source } = readEruvStatus(stored) ?? {}
  const said = readEruvStatus(sent)?.said
  return readEruvStatus({ ...source, ...(said && { said }) })
}

/** An admin's own edit of a status field on Places: a visitor's word kept
 *  or cleared is the edit's; where it's read from (and a page's stored
 *  "dated" from before Dec 1) stays the listing's, changed only through its source line
 *  (which reads the new page at once and starts its readings afresh). */
export function adminEruvStatus(stored: unknown, sent: unknown): EruvStatusValue | null {
  const was = readEruvStatus(stored)
  const next = readEruvStatus(sent)
  return readEruvStatus({ ...(was?.page && { page: was.page }), ...(!was?.page && was?.email && { email: was.email }), ...(was?.page && was?.dated && { dated: true }), ...(next?.said && { said: next.said }) })
}

/** The same for a map field: which parts show, its markers and the
 *  visitors' notes are the edit's; its address stays the listing's. */
export function adminMapLine(stored: unknown, sent: unknown): MapLineValue | null {
  const was = readMapLine(stored)
  const next = readMapLine(sent)
  return was ? readMapLine({ ...next, url: was.url }) : next
}

/** A map line field's value as stored or sent, or null with no address. */
export function readMapLine(raw: unknown): MapLineValue | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const url = text(r.url, 600)
  if (!url) return null
  const leaveOut = Array.isArray(r.leaveOut) ? [...new Set(r.leaveOut.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 120)))].slice(0, 40) : []
  const notes = readNotes(r.notes)
  return { url, ...(leaveOut.length > 0 && { leaveOut }), ...(r.hidePoints === true && { hidePoints: true }), ...(notes.length > 0 && { notes }) }
}

const MAP_LINE_KEYS = new Set(['url', 'leaveOut', 'hidePoints', 'notes'])

/** Whether a stored value is a map field's, by its shape alone: an address
 *  and nothing a map field doesn't have. */
export function isMapLineShaped(v: unknown): boolean {
  return !!readMapLine(v) && Object.keys(v as object).every((k) => MAP_LINE_KEYS.has(k))
}

function readNotes(raw: unknown): MapNote[] {
  if (!Array.isArray(raw)) return []
  return raw
    .flatMap((n): MapNote[] => {
      if (!n || typeof n !== 'object') return []
      const r = n as Record<string, unknown>
      const at = Array.isArray(r.at) && r.at.length === 2 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x)) ? (r.at as [number, number]) : null
      const words = text(r.text, 500)
      if (!at || Math.abs(at[0]) > 90 || Math.abs(at[1]) > 180 || !words || typeof r.on !== 'string' || Number.isNaN(Date.parse(r.on))) return []
      return [{ at: [at[0], at[1]], text: words, on: r.on }]
    })
    .slice(-MAX_NOTES)
}

const sameNote = (a: MapNote, b: MapNote) => a.at[0] === b.at[0] && a.at[1] === b.at[1] && a.text === b.text

/** What a visitor's edit makes of a map field (board G3): a newer map's
 *  address, and notes at spots, timed by the site when they're new. What of
 *  the map shows, and the notes already on it, stay the listing's: those
 *  are an admin's. */
export function visitorMapLine(stored: unknown, sent: unknown, now: string): MapLineValue | null {
  const was = readMapLine(stored)
  const next = readMapLine(sent)
  const url = next?.url ?? was?.url
  if (!url) return null
  const kept = was?.notes ?? []
  const added = (next?.notes ?? []).filter((n) => !kept.some((k) => sameNote(k, n))).map((n) => ({ ...n, on: now }))
  return readMapLine({ ...was, url, notes: [...kept, ...added] })
}

/** The same on approval, against the listing as it is then: its notes
 *  (less any an admin cleared since) and what of the map shows are the
 *  listing's; the address, and the notes sent with the edit (timed at or
 *  after `sentAt`), the edit's. */
export function keepMapSource(stored: unknown, sent: unknown, sentAt: string): MapLineValue | null {
  const was = readMapLine(stored)
  const next = readMapLine(sent)
  const url = next?.url ?? was?.url
  if (!url) return null
  const kept = was?.notes ?? []
  const from = Date.parse(sentAt) - 5 * 60_000
  const added = (next?.notes ?? []).filter((n) => Date.parse(n.on) >= from && !kept.some((k) => sameNote(k, n)))
  return readMapLine({ ...was, url, notes: [...kept, ...added] })
}

/** The field of a page holding its places' status, if it has one. */
export const statusFieldOf = (fields: readonly Pick<CategoryField, 'key' | 'type'>[]) => fields.find((f) => f.type === 'eruvStatus')

/** The field of a page holding its places' map line, if it has one. */
export const mapLineFieldOf = (fields: readonly Pick<CategoryField, 'key' | 'type'>[]) => fields.find((f) => f.type === 'mapLine')

/** The fields an eruv's website gives, found on its page by kind, never
 *  by key or name (tracker 110, Nov 30): its phone is the page's phone
 *  field, its website the link labelled Website (as Google's fill and the
 *  sync find it), and its email alerts the page's other link. A page an
 *  admin made with "Phone" and "Site" works as the Eruv page does. */
export type ContactKeys = { website: string | null; hotline: string | null; alerts: string | null }

export function contactKeysOf(fields: readonly Pick<CategoryField, 'key' | 'type' | 'label'>[]): ContactKeys {
  const links = fields.filter((f) => f.type === 'url')
  const website = links.find((f) => f.label.trim().toLowerCase() === 'website') ?? links[0]
  return {
    website: website?.key ?? null,
    hotline: fields.find((f) => f.type === 'tel')?.key ?? null,
    alerts: links.find((f) => f !== website)?.key ?? null,
  }
}

/** How a status field reads in a sentence: "the status page", "emails
 *  from jcor@…". */
export function statusSourceWords(v: EruvStatusValue | null): string {
  if (!v || (!v.page && !v.email && !v.emailed)) return 'Not set'
  if (v.page) return v.page
  return v.email ? `Emails from ${v.email}` : 'By email'
}
