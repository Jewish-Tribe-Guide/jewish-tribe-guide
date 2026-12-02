import { revalidateTag } from 'next/cache'
import { schemaMissing } from './supabase/schemaMissing'
import { getAdminClient } from './supabase/admin'
import { TAGS } from './cacheTags'
import type { MenuDish } from './menuReader'
import { MENU_LINK_KEY } from './menuLink'
import { MENU_CANT_READ_NOTE, READING_GIVES_UP_MS } from './watchJobs'
import { noteValidated } from './validatedDuring'
import { readAll } from '@/lib/readAll'
import { patchListing } from './listingPatch'
import { listsChange } from './changeParts'
import { recordActivity } from './activityStore'
import type { ActivityInput } from './activity'

// What the menu reader proposed for each food place, and what an admin
// decided (menu_reading, migration 065). Uncached: an admin screen. A
// missing table (the migration not run yet) isn't an error: the tab says so.

/** `reading`: a read under way (startMenuReading), never stored as such. */
export type MenuReadingStatus = 'proposed' | 'approved' | 'skipped' | 'failed' | 'reading'

export type StoredMenuReading = {
  resourceId: string
  status: MenuReadingStatus
  sourceUrl: string | null
  dishes: MenuDish[]
  /** Dishes on the listing this menu doesn't name (menuReader's `missing`). */
  missing: string[]
  note: string | null
  model: string | null
  readAt: string
  decidedAt: string | null
  decidedBy: string | null
}

function tableMissing(message: string | undefined): boolean {
  return schemaMissing('menu_reading', message)
}

const COLUMNS = 'resource_id, status, source_url, dishes, note, model, read_at, decided_at, decided_by'

type Row = {
  resource_id: string
  status: MenuReadingStatus
  source_url: string | null
  dishes: unknown
  note: string | null
  model: string | null
  read_at: string
  decided_at: string | null
  decided_by: string | null
}

// The listing's dishes a menu doesn't name are kept among the reading's
// dishes, each marked `missing` and with no words from the menu, so they
// need no migration. Split apart again on the way out.
type MissingEntry = { name: string; quote: ''; checked: false; missing: true }

export function storedDishes(dishes: MenuDish[], missing: readonly string[] = []): (MenuDish | MissingEntry)[] {
  return [...dishes, ...missing.map((name) => ({ name, quote: '' as const, checked: false as const, missing: true as const }))]
}

export function splitDishes(raw: unknown): { dishes: MenuDish[]; missing: string[] } {
  const all = Array.isArray(raw) ? (raw as (MenuDish & { missing?: true })[]) : []
  return {
    dishes: all.filter((d) => !d.missing),
    missing: all.filter((d) => d.missing && typeof d.name === 'string').map((d) => d.name),
  }
}

export function fromRow(r: Row, now = Date.now()): StoredMenuReading {
  const reading = isReadingRow(r)
  // A read that never finished (its function stopped): failed, saying so.
  const stale = reading && now - Date.parse(r.read_at) > READING_GIVES_UP_MS
  return {
    resourceId: r.resource_id,
    status: reading && !stale ? 'reading' : r.status,
    sourceUrl: r.source_url,
    ...splitDishes(r.dishes),
    note: stale ? READING_STOPPED_NOTE : r.note,
    model: r.model,
    readAt: r.read_at,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
  }
}

/** Every place's reading. `available` is false without migration 065. */
export async function listMenuReadings(community: string): Promise<{ readings: StoredMenuReading[]; available: boolean }> {
  const { data, error } = await readAll((from, to) => getAdminClient().from('menu_reading').select(COLUMNS).eq('community_id', community).order('resource_id').range(from, to))
  if (error) {
    if (tableMissing(error.message)) return { readings: [], available: false }
    throw new Error(`Failed to load menu readings: ${error.message}`)
  }
  // Not `.map(fromRow)`: map hands it the index as `now`, and a read that
  // never finished was "being read" for ever. Three from Nov 4 were, and
  // every admin screen open asked for Main dishes every 6s (Nov 24).
  const now = Date.now()
  return { readings: ((data ?? []) as Row[]).map((r) => fromRow(r, now)), available: true }
}

export async function getMenuReading(community: string, resourceId: string): Promise<StoredMenuReading | null> {
  const { data, error } = await getAdminClient().from('menu_reading').select(COLUMNS).eq('community_id', community).eq('resource_id', resourceId).maybeSingle()
  if (error) throw new Error(`Failed to load the menu reading: ${error.message}`)
  return data ? fromRow(data as Row) : null
}

/** A fresh reading replaces the last, and waits on an admin again. */
export async function saveMenuReading(
  community: string,
  resourceId: string,
  reading: { status: 'proposed' | 'failed'; sourceUrl: string | null; dishes: MenuDish[]; missing?: readonly string[]; note: string | null; model: string | null },
): Promise<StoredMenuReading> {
  const { data, error } = await getAdminClient()
    .from('menu_reading')
    .upsert(
      {
        community_id: community,
        resource_id: resourceId,
        status: reading.status,
        source_url: reading.sourceUrl,
        dishes: storedDishes(reading.dishes, reading.missing),
        note: reading.note,
        model: reading.model,
        read_at: new Date().toISOString(),
        decided_at: null,
        decided_by: null,
      },
      { onConflict: 'community_id,resource_id' },
    )
    .select(COLUMNS)
    .single()
  if (error) throw new Error(`Failed to save the menu reading: ${error.message}`)
  return fromRow(data as Row)
}

export async function decideMenuReading(community: string, resourceId: string, status: 'approved' | 'skipped', by: string): Promise<void> {
  const { error } = await getAdminClient()
    .from('menu_reading')
    .update({ status, decided_at: new Date().toISOString(), decided_by: by })
    .eq('community_id', community)
    .eq('resource_id', resourceId)
  if (error) throw new Error(`Failed to save the decision: ${error.message}`)
}

// ── Read in the background (the user, Nov 2) ───────────────────────────────
// "Why does it take so long to add menu": giving a menu link saves it and
// answers at once, and the menu is read after the reply (route's `after`).
// Meanwhile the place's reading says `reading`. Kept as a failed reading
// with this note, as "No menu" is kept below, so it needs no migration;
// a read that never finishes (the function stopped at its maxDuration, 300s
// since Nov 4) comes back as failed, saying so, once it's older than any
// read can run.

export const READING_NOTE = 'Reading its menu now'
export const READING_STOPPED_NOTE = 'Its read didn’t finish. Read it again.'
export { READING_GIVES_UP_MS }

function isReadingRow(r: Pick<Row, 'status' | 'note'>): boolean {
  return r.status === 'failed' && r.note === READING_NOTE
}

/** Marks a place's menu as being read, the last reading's dishes kept. */
export async function startMenuReading(community: string, resourceId: string, sourceUrl: string): Promise<StoredMenuReading> {
  const { data, error } = await getAdminClient()
    .from('menu_reading')
    .upsert(
      { community_id: community, resource_id: resourceId, status: 'failed', source_url: sourceUrl, note: READING_NOTE, read_at: new Date().toISOString(), decided_at: null, decided_by: null },
      { onConflict: 'community_id,resource_id' },
    )
    .select(COLUMNS)
    .single()
  if (error) throw new Error(`Failed to start reading the menu: ${error.message}`)
  return fromRow(data as Row)
}

// ── "No menu" (the user, Oct 20) ─────────────────────────────────────────────
// An admin's word that a place has no menu to read (a butcher, a caterer
// who cooks to order), so it stops counting as "couldn't be read" and isn't
// read again. Kept as a skipped reading with no dishes and this note, so it
// needs no migration. A reading made later (its menu link, photos, the menu
// watch finding dishes) replaces it, as any reading replaces the last.

export const NO_MENU_NOTE = 'No menu'

export function isNoMenu(r: Pick<StoredMenuReading, 'status' | 'note' | 'dishes'>): boolean {
  return r.status === 'skipped' && (r.note === NO_MENU_NOTE || r.note === MENU_CANT_READ_NOTE) && r.dishes.length === 0
}

/** `note`: MENU_CANT_READ_NOTE for one that can't be read (Nov 4). */
export async function markNoMenu(community: string, resourceId: string, by: string, note: string = NO_MENU_NOTE): Promise<StoredMenuReading> {
  const now = new Date().toISOString()
  const { data, error } = await getAdminClient()
    .from('menu_reading')
    .upsert(
      {
        community_id: community,
        resource_id: resourceId,
        status: 'skipped',
        source_url: null,
        dishes: [],
        note,
        model: null,
        read_at: now,
        decided_at: now,
        decided_by: by,
      },
      { onConflict: 'community_id,resource_id' },
    )
    .select(COLUMNS)
    .single()
  if (error) throw new Error(`Failed to save "no menu": ${error.message}`)
  return fromRow(data as Row)
}

/** Takes a place's reading away: "No menu" undone, it's as if never read. */
export async function clearMenuReading(community: string, resourceId: string): Promise<void> {
  const { error } = await getAdminClient().from('menu_reading').delete().eq('community_id', community).eq('resource_id', resourceId)
  if (error) throw new Error(`Failed to clear the menu reading: ${error.message}`)
}

/** Puts a menu link on a live listing, or takes it off (null) (details.menuUrl, menuLink.ts): the
 *  admin's "Give its menu link". From then on the tab reads it first and
 *  the menu watch watches it (syncMenuWatches). Read, then only the link
 *  written (listingPatch.ts). False when the listing isn't live. */
export async function saveMenuLink(community: string, resourceId: string, url: string | null): Promise<boolean> {
  const supabase = getAdminClient()
  const { data, error } = await supabase.from('resource').select('details').eq('community_id', community).eq('id', resourceId).eq('status', 'approved').maybeSingle()
  if (error) throw new Error(`Failed to load the listing: ${error.message}`)
  if (!data) return false
  // null: "Stop reading it", the link taken off.
  const had = (data as { details: Record<string, unknown> | null }).details ?? {}
  const details: Record<string, unknown> = { ...had }
  if (url) details[MENU_LINK_KEY] = url
  else delete details[MENU_LINK_KEY]
  try {
    await patchListing(community, resourceId, had, details)
  } catch (e) {
    throw new Error(`Failed to save the menu link: ${(e as Error).message}`)
  }
  return true
}

// ── Use this, and Edit's "Save to the listing" (Oct 21) ─────────────────────
// The Dishes page sets a place's list whole: the dishes its menu no longer
// names off, the new ones on (dishProposal.ts), or the list as an admin
// edited it. Each dish keeps its dates under whichever part it's in now;
// a dish taken off loses them. The ones its menu names are dated "on its
// menu" now (details.itemMenu, as approve_menu_dishes did): an admin saw
// them there. A dish added by hand gets no menu date, so a later read that
// misses it never crosses it out; it's dated "seen" instead (`seen`), as a
// dish added through the queue is: the admin knows it's there (the user,
// Oct 22: it showed no date until a reading found it).

const DATE_MAPS = ['itemMenu', 'itemSeen', 'itemGone'] as const

/** The listing's details with its dish lists set. Pure, for its tests. */
export function withMenuDishes(
  details: Record<string, unknown>,
  fieldKey: string,
  lists: { always: readonly string[]; sometimes: readonly string[] },
  dated: { names: readonly string[]; at: string; menuUrl: string | null; seen?: readonly string[] },
): Record<string, unknown> {
  const sk = `${fieldKey}_sometimes`
  const out: Record<string, unknown> = { ...details, [fieldKey]: [...lists.always], [sk]: [...lists.sometimes] }
  if (lists.sometimes.length === 0) delete out[sk]
  const onMenu = new Set(dated.names.map((n) => n.trim().toLowerCase()))
  const seenNow = new Set((dated.seen ?? []).map((n) => n.trim().toLowerCase()))
  for (const map of DATE_MAPS) {
    const all = details[map] && typeof details[map] === 'object' ? { ...(details[map] as Record<string, Record<string, string>>) } : {}
    const was = new Map<string, string>()
    for (const key of [fieldKey, sk]) for (const [label, at] of Object.entries(all[key] ?? {})) if (typeof at === 'string') was.set(label.trim().toLowerCase(), at)
    for (const [key, names] of [
      [fieldKey, lists.always],
      [sk, lists.sometimes],
    ] as const) {
      const next: Record<string, string> = {}
      for (const name of names) {
        const lower = name.trim().toLowerCase()
        const at = (map === 'itemMenu' && onMenu.has(lower)) || (map === 'itemSeen' && seenNow.has(lower)) ? dated.at : was.get(lower)
        if (at) next[name] = at
      }
      if (Object.keys(next).length) all[key] = next
      else delete all[key]
    }
    if (Object.keys(all).length) out[map] = all
    else delete out[map]
  }
  if (dated.menuUrl) out[MENU_LINK_KEY] = dated.menuUrl
  return out
}

/** The activity log's line for an admin's menu decision, or none when the
 *  dish lists didn't change (the user, Dec 2: an approval that only agrees
 *  with the listing isn't a change, so What changed doesn't say it). Its
 *  dishes come off the menu, not a person's edit, so it's an edit with no
 *  submission behind it, said the way an edit to the field is. */
export function menuApprovalActivity(
  community: string,
  resourceId: string,
  field: { key: string; label: string },
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  by: string,
): ActivityInput[] {
  const value = listsChange(field.key, before, after)
  if (!value) return []
  return [{ community, resourceId, kind: 'listing_edited', source: 'submission', actorEmail: by, changes: [{ key: field.key, label: field.label, value }] }]
}

/** Sets a live listing's dish lists (withMenuDishes). Read, then what changed
 *  written, as saveMenuLink. False when the listing isn't live. `log`: who
 *  decided, and the field's label, for the activity log (Dec 2: menu
 *  approvals never reached What changed). */
export async function setMenuDishes(
  community: string,
  resourceId: string,
  field: { key: string; label: string },
  lists: { always: readonly string[]; sometimes: readonly string[] },
  dated: { names: readonly string[]; at: string; menuUrl: string | null; seen?: readonly string[] },
  by: string,
): Promise<boolean> {
  const fieldKey = field.key
  const supabase = getAdminClient()
  const { data, error } = await supabase.from('resource').select('details').eq('community_id', community).eq('id', resourceId).eq('status', 'approved').maybeSingle()
  if (error) throw new Error(`Failed to load the listing: ${error.message}`)
  if (!data) return false
  const had = (data as { details: Record<string, unknown> | null }).details ?? {}
  const next = withMenuDishes(had, fieldKey, lists, dated)
  try {
    await patchListing(community, resourceId, had, next)
  } catch (e) {
    throw new Error(`Failed to save the dishes: ${(e as Error).message}`)
  }
  // Best-effort, as every log write: the dishes are on the listing by now.
  await recordActivity(menuApprovalActivity(community, resourceId, field, had, next, by))
  return true
}

// ── A menu read that agrees dates its dishes (the user, Oct 23) ─────────────
// "Everything should date what they check." The menu watch reads a place's
// menu every day; a read that finds the dishes the listing has dates each
// of them "seen" today (itemMenu, as an approval from the menu does), and a
// menu that hasn't changed since still names every dish it named, so
// those dates move too (menuWatchRun.ts). A dish added by hand that the
// menu never named keeps its own date.

/** Whether a read naming `names` agrees with the listing: it names at
 *  least one of the dishes the listing has. Validated, then, for Activity
 *  (validatedNights.ts), whether or not a date moves. Pure, for its tests. */
export function menuNamesListed(details: Record<string, unknown>, fieldKey: string, names: readonly string[]): boolean {
  const named = new Set(names.map((n) => n.trim().toLowerCase()))
  return [fieldKey, `${fieldKey}_sometimes`].some((key) => Array.isArray(details[key]) && (details[key] as unknown[]).some((n) => typeof n === 'string' && named.has(n.trim().toLowerCase())))
}

/** The details with the listing's dishes among `names` (any case) dated on
 *  the menu at `at`. Null when nothing moves. Pure, for its tests. */
export function withMenuChecked(details: Record<string, unknown>, fieldKey: string, names: readonly string[], at: string): Record<string, unknown> | null {
  const all = details.itemMenu && typeof details.itemMenu === 'object' ? { ...(details.itemMenu as Record<string, Record<string, string>>) } : {}
  const named = new Set(names.map((n) => n.trim().toLowerCase()))
  let moved = false
  for (const key of [fieldKey, `${fieldKey}_sometimes`]) {
    const listed = Array.isArray(details[key]) ? (details[key] as unknown[]).filter((n): n is string => typeof n === 'string') : []
    const had = all[key] ?? {}
    const next: Record<string, string> = { ...had }
    for (const name of listed) {
      if (!named.has(name.trim().toLowerCase())) continue
      if (next[name] !== at) moved = true
      next[name] = at
    }
    if (Object.keys(next).length) all[key] = next
  }
  return moved ? { ...details, itemMenu: all } : null
}

/** Dates a live listing's dishes from its menu (withMenuChecked). Read,
 *  then what changed written, as setMenuDishes. True when it wrote. */
export async function dateMenuDishes(community: string, resourceId: string, fieldKey: string, names: readonly string[], at = new Date().toISOString()): Promise<boolean> {
  if (names.length === 0) return false
  const supabase = getAdminClient()
  const { data, error } = await supabase.from('resource').select('details').eq('community_id', community).eq('id', resourceId).eq('status', 'approved').maybeSingle()
  if (error || !data) return false
  const had = (data as { details: Record<string, unknown> | null }).details ?? {}
  if (menuNamesListed(had, fieldKey, names)) noteValidated(resourceId, ['menus'])
  const details = withMenuChecked(had, fieldKey, names, at)
  if (!details) return false
  try {
    await patchListing(community, resourceId, had, details)
  } catch (e) {
    console.error(`[menu-watch] couldn’t date ${resourceId}’s dishes:`, (e as Error).message)
    return false
  }
  // As sourceConfirm.ts: outside Next there's no cache, and the date is
  // written by then.
  try {
    revalidateTag(TAGS.resources(community), 'max')
  } catch (e) {
    console.error(`[menu-watch] dated ${resourceId}’s dishes, but couldn’t refresh the cached listings:`, (e as Error).message)
  }
  return true
}
