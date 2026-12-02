import { hasBikurCholim, isHechsherField, type CategoryConfig, type CategoryField } from './categories'
import { contactFields, isEmailField } from './contactRead'
import { contactKeysOf } from './eruvFieldTypes'
import { fieldSources, pageReads } from './fieldSources'
import { websiteKeyOf, type GooglePlace } from './googleJob'
import { hoursJobCategories } from './hoursJob'
import type { NightKindId } from './jobRuns'
import { isKosherJobCategory, KOSHER_LIST_NAMES, type KosherList } from './kosherJob'
import { pageReadsFor } from './listingPageWatch'
import type { LinkStanding } from './linkCheck'
import type { Watch } from './watches'
import { MENU_CANT_READ_NOTE } from './watchJobs'

// ── What checks each thing on a listing (the user, Oct 31) ──────────────────
// A place is Not checked when anything on it that goes out of date has no
// check: its hours, phone, website, email, minyan times, hechsher or menu.
// Descriptions, notes and photos don't count, and the address is never
// checked. A blank field counts only when it's the place's main thing (a
// shul with no times is worth knowing; one with no email isn't). "You" kept
// a field isn't a check: nothing reads it again, so it counts as not checked
// (the user, Oct 31, of a place marked Not on Google). A job turned off
// checks nothing. Pure: Places and Watches both draw from it.
//
// To do is for what to act on, Places for how things stand (the user, Nov
// 3): a check To do was told to stop (No menu online, Not on Google, Stop
// reading it) lands here as Not checked, saying why.
//
// Any other field a watch could read (fieldSources) counts too, once filled
// in: an eruv's status (its main thing) and map, a second phone, a link
// (the user, Dec 1: "every field that has a watch as an option but isn't
// watching"). A field with no watch to offer never does.

export type CoverageBy = 'google' | 'website' | 'newsletter' | 'certifier' | 'refuah' | 'links' | 'eruv'

/** `why`: when nothing checks it because it was stopped, or can't be:
 *  "no menu online", "not on Google", "stopped reading", "its job is off". */
export type FieldCoverage = { key: string; label: string; by: CoverageBy[]; main: boolean; why?: string }

export type PlaceCoverage = {
  fields: FieldCoverage[]
  /** What nothing checks, its main thing first. */
  notWatched: string[]
  /** Beside each of notWatched, why, when it was stopped or can't be. */
  notCheckedWhy?: (string | null)[]
  /** Its main thing is among them. */
  mainMissing: boolean
  sources: CoverageBy[]
  /** The kosher lists that check its hechsher, by name ("KCL’s list"). */
  lists: string[]
  /** What keeps its name: never Not checked, since a name rarely goes out of date. */
  nameBy: CoverageBy[]
}

type Page = { watch: Pick<Watch, 'active'> }
type PagesIn = { id: string; off?: boolean; pages: readonly Page[]; newsletters?: readonly Pick<Watch, 'active'>[]; stopped?: readonly unknown[] }

/** Each job's places, as the Watches tab loads them. Null: not loaded. */
export type CoverageIn = {
  google: readonly GooglePlace[] | null
  times: readonly PagesIn[] | null
  hours: readonly PagesIn[] | null
  sites: readonly PagesIn[] | null
  dishes: readonly { id: string; menuUrl: string | null; menuWatch?: { active: boolean } | null; pages?: readonly Pick<Watch, 'active'>[]; menuAt?: string | null; reading?: { status: string; readAt?: string; note?: string | null } | null }[] | null
  hospitals: readonly { id: string; watch: Pick<Watch, 'active'> | null; notOnRefuah: boolean }[] | null
  /** `list`: which list has it (KosherList), named by KOSHER_LIST_NAMES. */
  kosher: readonly { id: string; on: readonly { list?: string }[] }[] | null
  links: readonly (Pick<LinkStanding, 'resourceId' | 'field'> & { key?: string })[] | null
  /** The links a watch opens instead of the weekly check (a hospital's
   *  Refuah page, an eruv's status page as its website): linksWatchesOpen. */
  linksOpened?: readonly { resourceId: string; key: string }[]
  /** Each eruv by its listing's ids: whether its status page, its emails
   *  and its map are read, and (`site`) whether its website watch is on,
   *  which reads the page's phone and other link (contactKeysOf). */
  eruvs?: readonly { ids: readonly string[]; page: boolean; email: boolean; map: boolean; site?: boolean }[] | null
  off: readonly NightKindId[]
}

type Listing = Record<string, unknown> & { id: string; phone?: string | null }

const filled = (v: unknown) => (typeof v === 'string' ? !!v.trim() : Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.keys(v).length > 0)
const reads = (p: PagesIn | undefined) => !!p && !p.off && p.pages.some((x) => x.watch.active)
const JOB_OFF = 'its job is off'
const STOPPED = 'stopped reading'
const CANT_READ = 'can’t be read'

export function placeCoverage(listing: Listing, category: CategoryConfig, input: CoverageIn): PlaceCoverage {
  const on = (kind: NightKindId) => !input.off.includes(kind)
  const id = listing.id
  const find = <T extends { id: string }>(list: readonly T[] | null) => list?.find((x) => x.id === id)
  const google = find(input.google)
  const pageJob = pageReadsFor(category)?.kind
  const times = find(input.times)
  const hours = find(input.hours)
  const sites = find(input.sites)
  const dishes = find(input.dishes)
  // A page of its own, whichever job reads it: phones and emails are read off every one.
  const ownSite =
    (on('times') && reads(times)) || (on('hours') && reads(hours)) || (on('sites') && (reads(sites) || !!dishes?.pages?.some((w) => w.active)))
  const fromGoogle = (field: 'hours' | 'phone' | 'website'): CoverageBy[] => {
    const kind = google?.fields.find((f) => f.field === field)?.by.kind
    if (kind === 'google') return on('google') ? ['google'] : ownSite ? ['website'] : []
    if (kind === 'website') return ownSite ? ['website'] : []
    if (kind === 'links') return on('links') ? ['links'] : []
    return []
  }
  const googleWhy = (field: 'hours' | 'phone' | 'website') => {
    const kind = google?.fields.find((f) => f.field === field)?.by.kind
    if (kind === 'google' && !on('google')) return JOB_OFF
    if (kind === 'you' && google?.notOnGoogle) return 'not on Google'
  }
  // Pages it had, all stopped, or their job turned off.
  const pagesWhy = (kind: NightKindId, p: PagesIn | undefined) => {
    if (!p?.pages.length && !p?.stopped?.length) return undefined
    if (!on(kind)) return JOB_OFF
    if (p.off || !p.pages.some((x) => x.watch.active)) return STOPPED
  }
  const fields: FieldCoverage[] = []
  const done = new Set<CategoryField>()
  const add = (key: string, label: string, by: CoverageBy[], main = false, why?: string, field?: CategoryField) => {
    if (field) done.add(field)
    fields.push({ key, label, by, main, ...(by.length === 0 && why ? { why } : {}) })
  }
  const fieldOf = (test: (f: CategoryField) => boolean) => category.detailFields.find(test)
  // A link the place's own watch opens (its Refuah page, its eruv status
  // page as its website) is checked by that watch, not the weekly one
  // (Dec 2: every hospital was Not checked for its Refuah link).
  const eruv = input.eruvs?.find((e) => e.ids.includes(id))
  const hospital = find(input.hospitals)
  // An eruv's website watch reads its page's phone and other link each day
  // (eruvWebsiteRun, ERUV_READ_FIELDS), and opens its website to do it
  // (Dec 2: every eruv's hotline was Not checked).
  const siteKeys = eruv?.site && on('eruvs') ? contactKeysOf(category.detailFields) : null
  const siteReads = (key: string) => !!siteKeys && [siteKeys.website, siteKeys.hotline, siteKeys.alerts].includes(key)
  const watchOpens = (key: string): CoverageBy[] | null => {
    if (!input.linksOpened?.some((l) => l.resourceId === id && l.key === key)) return null
    if (hospital?.watch?.active && on('hospitals')) return ['refuah']
    if (eruv?.page && on('eruvs')) return ['eruv']
    if (siteReads(key)) return ['website']
    return ownSite ? ['website'] : []
  }

  if (pageJob === 'times') {
    const by: CoverageBy[] = []
    if (on('times') && reads(times)) by.push('website')
    if (on('newsletters') && times?.newsletters?.some((w) => w.active)) by.push('newsletter')
    add('times', 'minyan times', by, true, pagesWhy('times', times), fieldOf((f) => f.type === 'minyanim'))
  }
  const mikvah = hoursJobCategories([category], 'hours').length > 0
  if (mikvah) {
    add('hours', 'hours', on('hours') && reads(hours) ? ['website'] : [], true, pagesWhy('hours', hours))
    for (const f of category.detailFields) if (f.type === 'hours') done.add(f)
  } else {
    const f = fieldOf((x) => x.key === 'hours' && x.type === 'hours')
    if (f && filled(listing.hours)) add('hours', 'hours', google ? fromGoogle('hours') : ownSite ? ['website'] : [], false, googleWhy('hours'), f)
  }
  if (hasBikurCholim(category)) {
    const h = find(input.hospitals)
    const why = h?.notOnRefuah ? 'not on Refuah' : h?.watch && !h.watch.active ? STOPPED : h?.watch && !on('hospitals') ? JOB_OFF : undefined
    add('hospital', 'hospital contacts', on('hospitals') && h?.watch?.active && !h.notOnRefuah ? ['refuah'] : [], true, why)
    for (const f of category.detailFields) if (f.type === 'contacts') done.add(f)
  }
  const hechsher = fieldOf(isHechsherField)
  const onLists = on('kosher') && isKosherJobCategory(category) ? (find(input.kosher)?.on ?? []) : []
  if (isKosherJobCategory(category)) add('hechsher', 'hechsher', onLists.length ? ['certifier'] : [], true)
  if (hechsher) done.add(hechsher)
  const dishesField = fieldOf((f) => f.type === 'tags' && f.label.trim().toLowerCase() === 'main dishes')
  if (dishesField) done.add(dishesField)
  // No menu online (Ben & Jerry's, Nov 2) left To do and was nowhere on Places.
  // One that can't be read isn't checked either, though its watch runs
  // (the user, Nov 4), until its dishes are given by hand.
  const r = dishes?.reading
  const cantRead = r?.status === 'failed' && !(dishes?.menuAt && r.readAt && Date.parse(dishes.menuAt) > Date.parse(r.readAt))
  if (r?.status === 'no_menu') add('menu', 'menu', [], false, r.note === MENU_CANT_READ_NOTE ? CANT_READ : 'no menu online')
  else if (dishes?.menuUrl) add('menu', 'menu', on('menus') && dishes.menuWatch?.active && !cantRead ? ['website'] : [], false, !on('menus') ? JOB_OFF : cantRead ? CANT_READ : dishes.menuWatch ? STOPPED : undefined)
  const phoneField = fieldOf((f) => f.key === 'phone')
  if (phoneField) done.add(phoneField)
  if (category.hasPhone !== false && filled(listing.phone)) add('phone', 'phone', google ? fromGoogle('phone') : ownSite || siteReads('phone') ? ['website'] : [], false, googleWhy('phone'), phoneField)
  const websiteKey = websiteKeyOf(category)
  const websiteField = websiteKey ? fieldOf((f) => f.key === websiteKey) : undefined
  if (websiteField) done.add(websiteField)
  if (websiteKey && filled(listing[websiteKey])) {
    const opened = watchOpens(websiteKey) ?? (siteReads(websiteKey) ? (['website'] as CoverageBy[]) : null) ?? (on('links') && input.links?.some((l) => l.resourceId === id && /website/i.test(l.field)) ? (['links'] as CoverageBy[]) : [])
    add('website', 'website', google ? fromGoogle('website') : opened, false, google ? googleWhy('website') : undefined, websiteField)
  }
  for (const f of category.detailFields) if (isEmailField(f)) done.add(f)
  for (const f of contactFields(category, listing)) {
    if (f.kind === 'email' && filled(listing[f.key])) add(f.key, 'email', ownSite ? ['website'] : [], false, undefined, fieldOf((x) => x.key === f.key))
  }

  // Every other field a watch could read.
  const page = { google: !!google, reads: pageReads(category) }
  for (const f of category.detailFields) {
    if (done.has(f)) continue
    const sources = fieldSources(f, page)
    const main = f.type === 'eruvStatus'
    if (!sources.length || (!main && !filled(listing[f.key]))) continue
    const by = new Set<CoverageBy>(watchOpens(f.key) ?? (siteReads(f.key) ? ['website'] : []))
    for (const s of sources) {
      if (!on(s.job)) continue
      if (s.id === 'eruvs' ? eruv?.page : s.id === 'emails' && s.job === 'eruvs' ? eruv?.email : s.id === 'map' ? eruv?.map : false) by.add('eruv')
      else if (s.id === 'links' && input.links?.some((l) => l.resourceId === id && (l.key ? l.key === f.key : l.field === f.label))) by.add('links')
      else if (s.id === 'site' && ownSite) by.add('website')
      else if (s.id === 'hospitals' && hospital?.watch?.active && !hospital.notOnRefuah) by.add('refuah')
    }
    const why = by.size ? undefined : sources.every((s) => !on(s.job)) ? JOB_OFF : undefined
    fields.push({ key: f.key, label: f.label.trim().toLowerCase(), by: [...by], main, ...(why ? { why } : {}) })
  }

  const missing = fields.filter((f) => f.by.length === 0)
  const ordered = [...missing.filter((f) => f.main), ...missing.filter((f) => !f.main)]
  return {
    fields,
    notWatched: ordered.map((f) => f.label),
    notCheckedWhy: ordered.map((f) => f.why ?? null),
    mainMissing: missing.some((f) => f.main),
    sources: [...new Set(fields.flatMap((f) => f.by))],
    lists: [...new Set(onLists.flatMap((o) => (o.list && o.list in KOSHER_LIST_NAMES ? [KOSHER_LIST_NAMES[o.list as KosherList]] : [])))],
    nameBy: on('google') && google?.fields.find((f) => f.field === 'name')?.by.kind === 'google' ? ['google'] : [],
  }
}

// ── Places' Watch menu ──────────────────────────────────────────────────────
// Places narrows by the Watches jobs now (watchList.ts, placeWatches); a
// place with something unchecked is its Nothing, said as this line.

/** "Not checked: menu (no menu online), phone". */
export const notCheckedLine = (c: Pick<PlaceCoverage, 'notWatched' | 'notCheckedWhy'>) =>
  `Not checked: ${c.notWatched.map((label, i) => (c.notCheckedWhy?.[i] ? `${label} (${c.notCheckedWhy[i]})` : label)).join(', ')}`
