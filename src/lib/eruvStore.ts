import { createHash } from 'node:crypto'
import { isHidden } from './hiddenPlaces'
import { getAdminClient } from './supabase/admin'
import type { CategoryField } from './categories'
import { postedInLaterWeek, type Eruv, type EruvStatus } from './eruv'
import type { EruvLineFile } from './eruvLine'
import { readingsToReset } from './eruvEdit'
import type { KeptEmail } from './eruvEmail'
import { contactKeysOf, mapLineFieldOf, readEruvStatus, readMapLine, statusFieldOf, type ContactKeys, type EruvStatusValue, type MapLineValue, type MapNote } from './eruvFieldTypes'
import { patchListing } from './listingPatch'
import { readAll } from './readAll'
import { listResourcesForAdmin } from './resourceStore'
import { SITE_STATE_KEYS } from './syncFields'

// ── Eruvs, as listings (Nov 29, tracker 110 step 2) ─────────────────────────
// Until Nov 29 each eruv was a row of its own `eruv` table (migration 074),
// beside the listings, and every change to how a place works had to be made
// twice (the user: "it's also messed things up in the past where we have to
// update two different places"). Now an eruv is a listing in a page with an
// Eruv status or Map line field (eruvFieldTypes.ts): the Eruv page, or any
// page an admin gives one. This file still speaks in eruvs, so the screens
// and the watches that used the table read the listings unchanged.
//
// - What a person set is the listing's: its name, its website, phone and
//   alerts link, and where its status and map are read from (the fields).
//   Each is found on its page by the field's kind (contactKeysOf), never by
//   a fixed key: until Nov 30 the four the old table had ("covers",
//   "website", "hotline", "alertsUrl") were read by those keys, so a page
//   whose phone field was keyed otherwise lost its hotline everywhere.
// - What the watches read is the site's: `eruvRead` and `lineRead` in the
//   listing's state (SITE_STATE_KEYS), by the field's key, written through
//   patchListing like every other job's.
// - An eruv's id is its listing's. The id it had in the table
//   (`center-city`) is its `legacyId`, so a link or a saved eruv from
//   before still finds it (eruvById).
//
// Uncached, as the table was: the status changes through the day, and
// /api/eruv reads it fresh. A copy made the listings from the old eruv
// table on Nov 30; migration 124 dropped the table.

type Details = Record<string, unknown>
type ListingRow = { id: string; community_id: string; category: string; name: string; status: string; details: Details | null; created_at?: string | null; reviewed_at?: string | null; hidden_at?: string | null }
type Page = { community_id: string; id: string; fields: CategoryField[] }

/** What the watches last read of a status field. */
type StatusRead = {
  status?: EruvStatus
  words?: string | null
  postedOn?: string | null
  checkedAt?: string | null
  errorAt?: string | null
  error?: string | null
  emailKept?: KeptEmail | null
  /** When the eruv's post first read as it reads now: a visitor's approved
   *  word stands until the eruv posts something new (board G2). Absent on
   *  reads from before Nov 30, until the post changes. */
  since?: string | null
  /** The post's date was once seen to move to a later week, so the page
   *  posts each week (Dec 1, after board H6): from then on an old date
   *  means not posted yet this week. Worked out from the post, never asked
   *  of an admin. A date alone isn't enough: Center City dates a post it
   *  keeps "as needed". Cleared with the readings when the page changes.
   *  (H6's first `dated`, set by any date, is no longer read.) */
  weekly?: boolean
}
/** What the watches last read of a map line field. */
type LineRead = {
  file?: EruvLineFile | null
  readAt?: string | null
  error?: string | null
  missing?: string[]
  /** When the eruv's map last changed: a visitor's note from before it is
   *  taken off (board G3). Absent on reads from before Nov 30. */
  since?: string | null
}

/** Everything an admin sets and sees about one eruv. `rawLine` is the last
 *  good read of its map, every part of it. */
export type AdminEruv = Eruv & {
  /** Its page's Website and other link (contactKeysOf): what its website
   *  watch reads, and the alerts link it finds there. */
  website: string | null
  alertsUrl: string | null
  /** What it holds for its page's other fields ("Certified by"), by field
   *  key. Absent when none. */
  details?: Record<string, unknown>
  lineUrl: string | null
  active: boolean
  rawLine: EruvLineFile | null
  lineReadAt: string | null
  lineError: string | null
  /** When its map last changed, as read (board H5: "Changed Nov 28"). */
  lineSince?: string | null
  lineLeaveOut: string[]
  lineHidePoints: boolean
  /** Left-out names its map no longer has, as last told to the admins. */
  lineMissing: string[]
  /** The address its status emails come from (eruvEmail.ts). */
  statusEmail: string | null
  /** The last email from it the guide couldn't read, for an admin. */
  statusEmailKept: KeptEmail | null
  /** When it last changed, or was last read: Places' "Changed Oct 31". */
  updatedAt?: string | null
}

/** Where an eruv's map is, and what an admin chose to show of it. */
export type EruvMapSource = {
  communityId: string
  id: string
  name: string
  lineUrl: string
  rawLine: EruvLineFile | null
  lineLeaveOut: string[]
  lineHidePoints: boolean
  lineMissing: string[]
  /** Why its last read failed, if it did. */
  lineError: string | null
  /** Visitors' notes on it, approved (board G3), and when its map last
   *  changed: a note from before that is taken off. */
  lineNotes: MapNote[]
  lineSince: string | null
}

/** A page's fields an eruv's status, map and website reading use. */
type Keys = { status: string | null; map: string | null } & ContactKeys
const contactKeys = (keys: ContactKeys): string[] => [keys.website, keys.hotline, keys.alerts].filter((k): k is string => !!k)
const SITE_KEYS = new Set(SITE_STATE_KEYS)

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const obj = <T>(v: unknown): T | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : undefined)

/** A page's status and map fields' keys, when it has either. */
function eruvKeys(page: Pick<Page, 'fields'>): Keys | null {
  // A page has them or it doesn't, as with any field.
  const fields = Array.isArray(page.fields) ? page.fields : []
  const status = statusFieldOf(fields)?.key ?? null
  const map = mapLineFieldOf(fields)?.key ?? null
  return status || map ? { status, map, ...contactKeysOf(fields) } : null
}

/** The pages whose listings are eruvs, with the keys of their two fields:
 *  one community's, or every community's. */
async function eruvPages(community?: string): Promise<(Page & { keys: Keys })[]> {
  let q = getAdminClient().from('category').select('community_id, id, fields')
  if (community) q = q.eq('community_id', community)
  const { data, error } = await q
  if (error) throw new Error(`Failed to load the eruv pages: ${error.message}`)
  return ((data ?? []) as Page[]).flatMap((p) => {
    const keys = eruvKeys(p)
    return keys ? [{ ...p, keys }] : []
  })
}

type Found = { row: ListingRow; keys: Keys }

/** Every eruv listing of `community` (or of every community), with its
 *  page's keys. `approvedOnly` leaves out the hidden ones.
 *
 *  An eruv is a listing with its Status or Map filled in, on whatever
 *  page (board F8, Nov 30): a shul page given a Status field doesn't make
 *  every shul an eruv, only the ones it's filled in for, and the Eruv page
 *  is no different (tracker 110: no page is told apart by its kind or its
 *  addresses). */
/** `site`: what visitors see (on the site, not hidden). `watched`: what
 *  the watches read (on the site, hidden too: hiddenPlaces.ts). `all`:
 *  the admin's, archived too. */
async function eruvListings(community: string | undefined, which: 'site' | 'watched' | 'all'): Promise<Found[]> {
  const statuses = which === 'all' ? ['approved', 'archived'] : ['approved']
  // One community's: out of the read Places and every Watches job make,
  // started beside the pages, so inside shareReads it is the same read
  // (watchJobPlaces.test.ts).
  const [pages, rows] = community
    ? await Promise.all([eruvPages(community), listResourcesForAdmin(community) as Promise<ListingRow[]>])
    : await eruvPages().then(async (pages) => [pages, pages.length ? await everyCommunitysListings(pages) : []] as const)
  if (pages.length === 0) return []
  return rows
    .filter((row) => statuses.includes(row.status) && (which !== 'site' || !isHidden(row)))
    .flatMap((row) => {
      const page = pages.find((p) => p.community_id === row.community_id && p.id === row.category)
      if (!page) return []
      const f = { row, keys: page.keys }
      const { status, map } = readings(f)
      return status || map ? [f] : []
    })
    .sort((a, b) => a.row.name.localeCompare(b.row.name) || a.row.id.localeCompare(b.row.id))
}

/** Every community's listings in the eruv pages, for the daily map check. */
async function everyCommunitysListings(pages: Page[]): Promise<ListingRow[]> {
  const { data, error } = await readAll((from, to) =>
    getAdminClient()
      .from('resource')
      .select('id, community_id, category, name, status, details, created_at, reviewed_at')
      .in('category', [...new Set(pages.map((p) => p.id))])
      .in('status', ['approved', 'archived'])
      .order('id')
      .range(from, to),
  )
  if (error) throw new Error(`Failed to load eruvim: ${error.message}`)
  return (data ?? []) as ListingRow[]
}

function readings(f: Found) {
  const d = f.row.details ?? {}
  const status = f.keys.status ? readEruvStatus(d[f.keys.status]) : null
  const map = f.keys.map ? readMapLine(d[f.keys.map]) : null
  const sRead = (f.keys.status && obj<Record<string, StatusRead>>(d.eruvRead)?.[f.keys.status]) || {}
  const lRead = (f.keys.map && obj<Record<string, LineRead>>(d.lineRead)?.[f.keys.map]) || {}
  return { d, status, map, sRead, lRead }
}

/** The listing's details that are its page's own fields: not its
 *  website, phone or alerts, not its status or map, not the site's own keys. */
function ownDetails(f: Found): Details | undefined {
  const skip = new Set<string>([...contactKeys(f.keys), ...(f.keys.status ? [f.keys.status] : []), ...(f.keys.map ? [f.keys.map] : [])])
  const own = Object.fromEntries(Object.entries(f.row.details ?? {}).filter(([k]) => !skip.has(k) && !SITE_KEYS.has(k)))
  return Object.keys(own).length > 0 ? own : undefined
}

function fromListing(f: Found): Eruv {
  const { d, status, sRead } = readings(f)
  return {
    id: f.row.id,
    category: f.row.category,
    name: f.row.name,
    hotline: f.keys.hotline ? str(d[f.keys.hotline]) : null,
    statusUrl: status?.page ?? null,
    statusDated: !!status?.page && (!!status.dated || !!sRead.weekly),
    status: sRead.status ?? null,
    statusWords: sRead.words ?? null,
    statusPostedOn: sRead.postedOn ?? null,
    statusCheckedAt: sRead.checkedAt ?? null,
    statusErrorAt: sRead.errorAt ?? null,
    statusError: sRead.error ?? null,
    // A visitor's approved word, until the eruv posts something new.
    ...(status?.said && (!sRead.since || status.said.at > sRead.since) && { statusSaid: status.said }),
    // Whether, never the address: that's an admin's.
    statusEmailed: !status?.page && !!status?.email,
    ...(str(d.legacyId) && { legacyId: str(d.legacyId)! }),
  }
}

const latest = (...at: (string | null | undefined)[]) => at.filter((x): x is string => !!x).sort().pop() ?? null

function fromAdminListing(f: Found): AdminEruv {
  const { d, status, map, sRead, lRead } = readings(f)
  const details = ownDetails(f)
  return {
    ...fromListing(f),
    website: f.keys.website ? str(d[f.keys.website]) : null,
    alertsUrl: f.keys.alerts ? str(d[f.keys.alerts]) : null,
    ...(details && { details }),
    lineUrl: map?.url ?? null,
    active: f.row.status === 'approved',
    rawLine: lRead.file ?? null,
    lineReadAt: lRead.readAt ?? null,
    lineError: lRead.error ?? null,
    lineSince: lRead.since ?? null,
    lineLeaveOut: map?.leaveOut ?? [],
    lineHidePoints: !!map?.hidePoints,
    lineMissing: lRead.missing ?? [],
    statusEmail: status?.page ? null : (status?.email ?? null),
    statusEmailKept: sRead.emailKept ?? null,
    updatedAt: latest(f.row.reviewed_at, sRead.checkedAt, sRead.errorAt),
  }
}

/** A community's eruvim on the site, by name. `available` is false when
 *  it has no page with a status or map field. */
export async function listEruvim(community: string): Promise<{ eruvim: Eruv[]; available: boolean }> {
  const found = await eruvListings(community, 'site')
  return { eruvim: found.map(fromListing), available: found.length > 0 || (await eruvPages(community)).length > 0 }
}

/** Every eruv of a community, hidden ones too, for its admin tab. */
export async function listEruvimForAdmin(community: string): Promise<{ eruvim: AdminEruv[]; available: boolean }> {
  const found = await eruvListings(community, 'all')
  return { eruvim: found.map(fromAdminListing), available: found.length > 0 || (await eruvPages(community)).length > 0 }
}

/** The eruvim on the site that publish a map: one community's, for its map
 *  (hidden ones left out),
 *  or every community's, hidden too, for the daily check. */
export async function listEruvMapSources(community?: string): Promise<EruvMapSource[]> {
  return (await eruvListings(community, community ? 'site' : 'watched')).flatMap((f) => {
    const e = fromAdminListing(f)
    return e.lineUrl
      ? [
          {
            communityId: f.row.community_id,
            id: e.id,
            name: e.name,
            lineUrl: e.lineUrl,
            rawLine: e.rawLine,
            lineLeaveOut: e.lineLeaveOut,
            lineHidePoints: e.lineHidePoints,
            lineMissing: e.lineMissing,
            lineError: e.lineError,
            lineNotes: readings(f).map?.notes ?? [],
            lineSince: readings(f).lRead.since ?? null,
          },
        ]
      : []
  })
}

/** A short fingerprint of what an admin chose about a community's maps:
 *  which eruvim show, where each map is, what's left out, markers hidden.
 *  /api/eruv/maps is kept at the CDN for an hour, so the maps are asked for
 *  under this (Oct 15: a change in the admin was still the old one on the
 *  map). An admin's change is a new address, read fresh; nothing else is.
 *  Not the eruv's own map changing: the nightly read and then the hour.
 *  Null when it can't be read; the maps are then asked for as before. */
export async function eruvMapsVersion(community: string): Promise<string | null> {
  try {
    const found = await eruvListings(community, 'all')
    const chosen = found
      .map((f) => ({ id: f.row.id, active: f.row.status === 'approved', map: readings(f).map }))
      .sort((a, b) => a.id.localeCompare(b.id))
    return createHash('sha1').update(JSON.stringify(chosen)).digest('hex').slice(0, 12)
  } catch {
    return null
  }
}

/** One eruv listing by its id, or the id it had in the table. */
async function eruvById(community: string, id: string): Promise<Found | null> {
  const found = await eruvListings(community, 'all')
  return found.find((f) => f.row.id === id) ?? found.find((f) => str(f.row.details?.legacyId) === id) ?? null
}

/** Changes the listing's details from what `edit` makes of them, through
 *  the site's one writer of its keys. */
async function patchEruv(community: string, id: string, edit: (f: Found) => Details, columns?: { name?: string }): Promise<Found> {
  const f = await eruvById(community, id)
  if (!f) throw new Error(`No eruv ${id} in ${community}`)
  const before = f.row.details ?? {}
  const after = edit(f)
  const ok = await patchListing(community, f.row.id, before, after, columns ? { columns } : {})
  if (!ok) throw new Error(`The eruv ${id} is gone`)
  return f
}

const withStatusRead = (f: Found, d: Details, change: (r: StatusRead) => StatusRead): Details => {
  if (!f.keys.status) throw new Error(`${f.row.name} has no status field`)
  const all = obj<Record<string, StatusRead>>(d.eruvRead) ?? {}
  return { ...d, eruvRead: { ...all, [f.keys.status]: change(all[f.keys.status] ?? {}) } }
}
const withLineRead = (f: Found, d: Details, change: (r: LineRead) => LineRead): Details => {
  if (!f.keys.map) throw new Error(`${f.row.name} has no map field`)
  const all = obj<Record<string, LineRead>>(d.lineRead) ?? {}
  return { ...d, lineRead: { ...all, [f.keys.map]: change(all[f.keys.map] ?? {}) } }
}

export type StatusWrite =
  | { ok: true; status: EruvStatus; words: string | null; postedOn: string | null; at: string }
  | { ok: false; error: string; at: string }

/** A read: what it said, or why it couldn't be read. A failed read keeps
 *  the last status, so the page can say when it was last read properly. */
const statusChange = (read: StatusWrite) => (r: StatusRead): StatusRead =>
  read.ok
    ? {
        ...r,
        status: read.status,
        words: read.words,
        postedOn: read.postedOn,
        ...(postedInLaterWeek(r.postedOn, read.postedOn) && { weekly: true }),
        checkedAt: read.at,
        error: null,
        since: r.status === read.status && (r.words ?? null) === read.words && (r.postedOn ?? null) === read.postedOn ? (r.since ?? null) : read.at,
      }
    : { ...r, errorAt: read.at, error: read.error.slice(0, 300) }

/** Records one read of an eruv's page. */
export async function saveStatusRead(community: string, id: string, read: StatusWrite): Promise<void> {
  await patchEruv(community, id, (f) => withStatusRead(f, f.row.details ?? {}, statusChange(read)))
}

/** The eruvim on the site whose status comes by email, by the address it
 *  comes from: to find the eruv an email is from. An eruv with a status
 *  page is read from its page, never its emails. */
export async function listEmailedEruvim(community: string): Promise<AdminEruv[]> {
  return (await eruvListings(community, 'watched')).map(fromAdminListing).filter((e) => e.statusEmail && !e.statusUrl)
}

/** Records one email from an eruv: its status, or why it couldn't be read
 *  (`read`, as a page read), and the email kept for an admin when it
 *  couldn't (`kept`; null clears the one kept before). */
export async function saveEmailRead(community: string, id: string, read: StatusWrite | null, kept: KeptEmail | null): Promise<void> {
  await patchEruv(community, id, (f) => withStatusRead(f, f.row.details ?? {}, (r) => ({ ...(read ? statusChange(read)(r) : r), emailKept: kept })))
}

/** Records one read of an eruv's map: a new copy when it changed (kept for
 *  when their site can't be reached), or why it couldn't be read. */
export async function saveLineRead(
  community: string,
  id: string,
  read: { ok: true; file: EruvLineFile | null; at: string } | { ok: false; error: string; at: string },
): Promise<void> {
  await patchEruv(community, id, (f) =>
    withLineRead(f, f.row.details ?? {}, (r) =>
      read.ok ? { ...r, ...(read.file ? { file: read.file, since: read.at } : {}), readAt: read.at, error: null } : { ...r, readAt: read.at, error: read.error.slice(0, 300) },
    ),
  )
}

/** The left-out names an eruv's map no longer has, as told to the admins. */
export async function saveLineMissing(community: string, id: string, missing: string[]): Promise<void> {
  await patchEruv(community, id, (f) => withLineRead(f, f.row.details ?? {}, (r) => ({ ...r, missing })))
}

/** The fields an admin edits, by their names in AdminEruv. */
export type EruvEdit = Partial<
  Pick<
    AdminEruv,
    'name' | 'website' | 'hotline' | 'alertsUrl' | 'statusUrl' | 'statusDated' | 'statusEmail' | 'lineUrl' | 'active' | 'lineLeaveOut' | 'lineHidePoints'
  >
> & {
  /** The page's own fields' values, all of them (eruvFields.ts). */
  details?: Record<string, unknown>
}

/** What `edit` makes of an eruv's details. `keys` are its page's fields. */
export function editedDetails(before: Details, keys: Keys, edit: EruvEdit): Details {
  const next: Details = { ...before }
  if (edit.details) {
    // All of the page's own fields: one not sent is one emptied.
    for (const k of Object.keys(next)) if (!contactKeys(keys).includes(k) && k !== keys.status && k !== keys.map && !SITE_KEYS.has(k)) delete next[k]
    Object.assign(next, edit.details)
  }
  // Into the page's own field of that kind; a page without one keeps none.
  for (const [k, key] of [['website', keys.website], ['hotline', keys.hotline], ['alertsUrl', keys.alerts]] as const) {
    if (!(k in edit) || !key) continue
    const v = edit[k]
    if (v) next[key] = v
    else delete next[key]
  }
  if (keys.status && ('statusUrl' in edit || 'statusEmail' in edit || 'statusDated' in edit)) {
    const was = readEruvStatus(before[keys.status])
    const page = 'statusUrl' in edit ? edit.statusUrl : was?.page
    const email = 'statusEmail' in edit ? edit.statusEmail : was?.email
    const dated = 'statusDated' in edit ? edit.statusDated : page === was?.page ? was?.dated : undefined
    const value: EruvStatusValue = { ...(page && { page }), ...(!page && email && { email }), ...(page && dated && { dated: true }), ...(was?.said && { said: was.said }) }
    if (value.page || value.email || value.said) next[keys.status] = value
    else delete next[keys.status]
  }
  if (keys.map && ('lineUrl' in edit || 'lineLeaveOut' in edit || 'lineHidePoints' in edit)) {
    const was = readMapLine(before[keys.map])
    const url = 'lineUrl' in edit ? edit.lineUrl : was?.url
    const leaveOut = 'lineLeaveOut' in edit ? edit.lineLeaveOut : was?.leaveOut
    const hidePoints = 'lineHidePoints' in edit ? edit.lineHidePoints : was?.hidePoints
    const value: MapLineValue | null = url ? { url, ...(leaveOut?.length && { leaveOut }), ...(hidePoints && { hidePoints: true }), ...(was?.notes && { notes: was.notes }) } : null
    if (value) next[keys.map] = value
    else delete next[keys.map]
  }
  return next
}

/** Saves an admin's edit. A new status page or map address starts afresh:
 *  the old reading was of the old page (readingsToReset). */
export async function updateEruv(community: string, id: string, edit: EruvEdit, stored: { statusUrl: string | null; lineUrl: string | null }): Promise<void> {
  const reset = readingsToReset(edit, stored)
  const f = await patchEruv(
    community,
    id,
    (f) => {
      let next = editedDetails(f.row.details ?? {}, f.keys, edit)
      if (reset.status && f.keys.status) next = withStatusRead(f, next, () => ({}))
      if (reset.line && f.keys.map) next = withLineRead(f, next, () => ({}))
      return next
    },
    edit.name ? { name: edit.name } : undefined,
  )
  if ('active' in edit) {
    const { error } = await getAdminClient()
      .from('resource')
      .update({ status: edit.active ? 'approved' : 'archived' })
      .eq('community_id', community)
      .eq('id', f.row.id)
    if (error) throw new Error(`Failed to save the eruv: ${error.message}`)
  }
}
