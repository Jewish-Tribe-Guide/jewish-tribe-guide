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
}

/** Where an eruv's map is, and what of it shows. */
export type MapLineValue = {
  url: string
  /** Parts of the file left off the map, by name. */
  leaveOut?: string[]
  /** The file's markers (points) left off. */
  hidePoints?: boolean
}

const text = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)

/** An eruv status field's value as stored or sent, or null with nothing to
 *  read it from. */
export function readEruvStatus(raw: unknown): EruvStatusValue | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const page = text(r.page, 600)
  const email = text(r.email, 200)?.toLowerCase()
  if (!page && !email) return null
  return { ...(page && { page }), ...(email && { email }), ...(r.dated === true && { dated: true }) }
}

/** A map line field's value as stored or sent, or null with no address. */
export function readMapLine(raw: unknown): MapLineValue | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const url = text(r.url, 600)
  if (!url) return null
  const leaveOut = Array.isArray(r.leaveOut) ? [...new Set(r.leaveOut.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 120)))].slice(0, 40) : []
  return { url, ...(leaveOut.length > 0 && { leaveOut }), ...(r.hidePoints === true && { hidePoints: true }) }
}

/** The field of a page holding its places' status, if it has one. */
export const statusFieldOf = (fields: readonly Pick<CategoryField, 'key' | 'type'>[]) => fields.find((f) => f.type === 'eruvStatus')

/** The field of a page holding its places' map line, if it has one. */
export const mapLineFieldOf = (fields: readonly Pick<CategoryField, 'key' | 'type'>[]) => fields.find((f) => f.type === 'mapLine')

/** How a status field reads in a sentence: "the status page", "emails
 *  from jcor@…". */
export function statusSourceWords(v: EruvStatusValue | null): string {
  if (!v) return 'Not set'
  if (v.page) return v.page
  return `Emails from ${v.email}`
}
