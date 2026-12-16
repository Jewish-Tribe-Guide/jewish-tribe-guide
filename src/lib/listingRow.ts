import { isBikurCholimField, selectValues, type CategoryConfig, type CategoryField } from './categories'
import { CLOSURE_LABELS, dayAndMinutesInTimezone, getOpenStatus, HOURS_TIMEZONE, hoursNextOpening } from './hours'
import { zmanimDate } from './zmanimRequest'
import { travelParts } from './listingTravel'
import type { DirectoryResource, ZmanimData } from '@/types'
import type { SearchFound } from './askSearch'
import { confirmedAnywhere } from './boxDates'
import type { ShulRowStatus } from './upcomingDavening'
import { secondLineFields, thirdLineFields } from './cardLines'
import { readHost, readWhen, whenTimeText } from './whenField'
import { caveatLine } from './kosherQuestions'

/** A restaurant's dishes, not a store's items: the noun itemWording reads
 *  from countLabel (not imported from itemMarks, which imports this file
 *  by way of listingView). */
const isDishes = (field: CategoryField) => (field.countLabel ?? '').trim().toLowerCase().split(/\s+/).at(-1) === 'dish'

// ── A listing row ────────────────────────────────────────────────────────────
// A directory row is two lines, as in the redesign's mockups: the name and
// where it is, then the facts that decide whether to open it, in the order
// they matter. A third line only when something is off.
//
//   Goldie · Rittenhouse
//   Open until 8 PM · 0.4 mi · Parve · IKC · Restaurant
//   ⚠ Some drinks not certified
//
//   Fitz on 4th · Queen Village
//   Opens 4 PM · 1.2 mi · Parve · IKC
//
//   GIANT · Center City
//   Open until 10 PM · 0.9 mi
//   Wine, challah, deli, cheese
//
// Plain text, not chips. The row itself opens the listing, and the filters
// above the list are where to narrow it; a row of pill buttons made every
// fact look like a control and every card look busy. Colour only where it
// means something: green for open, rust for "check first" (closing soon,
// temporarily closed, a hechsher caveat), red for permanently closed.

export type RowFactTone = 'open' | 'caution' | 'closed' | 'minyan' | 'opens' | 'quiet' | 'plain'

export type RowFact = {
  text: string
  tone: RowFactTone
  /** Shown on hover: a caveat's note, say. */
  title?: string
  /** The items, said on a line of their own (see listingRowFacts). */
  ownLine?: boolean
  /** The names in `text`, and how many more, for a line that shows only
   *  the names that fit whole (a row's dishes). */
  names?: { shown: string[]; more: number }
  /** How far it is: a row says it at the right of the name (board
   *  rows-distance-right, Dec 12), the list being nearest first. */
  distance?: boolean
  /** A yes/no or choice field's value ("Parve", "IKC"): a row whose own
   *  words say what the place is leaves these to the listing (board
   *  rows-whatsapp-height, C). */
  badge?: boolean
}

/** The yes/no and choice fields on the row's second line, as the admin
 *  chose them (cardLines.ts). Everything else waits for the opened
 *  listing. */
export function rowBadgeFields(category: CategoryConfig): CategoryField[] {
  return secondLineFields(category.detailFields)
}

/** "7:00 PM" → "7 PM"; "6:30 PM" stays. */
function shortTime(label: string): string {
  return label.replace(/:00(?= [AP]M$)/, '')
}

/** `now` null (before the page has hydrated): no open, closing or opening
 *  fact, since those wait for the visitor's own clock. A closure stays. */
export function listingRowFacts(
  item: DirectoryResource,
  category: CategoryConfig,
  now: Date | null,
  opts: {
    /** A shul's davening (see shulRowByShul). */
    shul?: ShulRowStatus | null
    /** A field the row's group heading already says ("Orthodox
     *  (Ashkenazi) · 7" above seven rows): left off the row. */
    omitKey?: string | null
    /** The badge fields in the order the row says them (badgeOrderByShare):
     *  a phone's line drops whole facts from its end, so the one most
     *  places on the page share goes last. Unset: the admin's order. */
    badgeOrder?: string[] | null
    /** Badge fields the row says elsewhere: a food place's kind
     *  ("Restaurant") when its own words say what it is. */
    omitKeys?: string[]
    /** A closed place says when it opens ("Opens Sun 8 AM"), as the
     *  listing's own top does. Unset, a row says "Closed": people look
     *  at a row to see open or closed (the user, Dec 12), and the time
     *  is its hover title. */
    whenOpens?: boolean
    /** A search asked of a day ("open sunday", see SearchFound): that
     *  day's hours, said in place of open or closed now. */
    day?: SearchFound['day']
  } = {},
): RowFact[] {
  const facts: RowFact[] = []
  const fields = category.detailFields
  const hoursKeys = fields.filter((f) => f.type === 'hours').map((f) => f.key)

  // An event (a When field, board N6): its time first, the day being the
  // group's heading, then who's putting it on.
  for (const f of fields) {
    if (f.type !== 'when') continue
    const w = readWhen(item[f.key])
    const text = w ? whenTimeText(w) : ''
    if (text) facts.push({ text, tone: 'plain' })
  }
  for (const f of fields) {
    if (f.type !== 'host') continue
    const host = readHost(item[f.key])
    if (host) facts.push({ text: host.name, tone: 'plain' })
  }

  // Hours split by who they're for (a mikvah's women's, men's and keilim
  // hours): open or closed depends on which, so a row says neither (the
  // user, Dec 12). The opened listing's top still says it.
  const splitHours = !opts.whenOpens && fields.some((f) => f.type === 'hours' && f.audienceKey)
  const { isOpen, closing, closure } = splitHours ? { isOpen: false, closing: null, closure: null } : getOpenStatus(item, hoursKeys, now)
  if (closure) {
    facts.push({ text: CLOSURE_LABELS[closure], tone: closure === 'permanent' ? 'closed' : 'caution' })
  } else if (opts.day) {
    const when = opts.day.windows.map((w) => `${w.label ? `${w.label} ` : ''}${shortTime(w.opens)}–${w.closes === '11:59 PM' ? 'midnight' : shortTime(w.closes)}`).join(', ')
    facts.push({ text: `${opts.day.label.slice(0, 3)} ${when}`, tone: 'open' })
  } else if (isOpen) {
    // 11:59 PM is how "open till midnight" is stored; it isn't a time anyone
    // would say. Overnight hours give no closing label at all.
    const until = closing && closing.closeLabel !== '11:59 PM' ? shortTime(closing.closeLabel) : null
    // A Friday is no different: every place shuts before candles, so
    // "Until 4 PM, before candles" in amber said what everyone knows, and
    // made a normal Friday look like a warning (the user, Dec 11: "I don't
    // like that we do 'before candles' on listing times"). Closes soon is
    // the deadline that matters, on any day.
    if (closing?.closesSoon && until) facts.push({ text: `Closes soon · ${until}`, tone: 'caution' })
    else facts.push({ text: until ? `Open until ${until}` : 'Open', tone: 'open' })
  } else if (now && hoursKeys.length > 0 && !splitHours) {
    // When it opens next, which is what someone deciding where to go wants
    // from a closed place. A place with no hours, or saved as closed every
    // day, says so rather than looking closed. Hours written as free text
    // (from before hours had a shape) say nothing: they can't be read.
    const next = hoursKeys.map((k) => hoursNextOpening(item[k], now)).find((n) => n !== null)
    const unreadable = hoursKeys.some((k) => typeof item[k] === 'string' && (item[k] as string).trim())
    if (next) facts.push(opts.whenOpens ? { text: `Opens ${next}`, tone: 'opens' } : { text: 'Closed', tone: 'opens', title: `Opens ${next}` })
    // No hours: a row says nothing (the user, Dec 12); the listing's top
    // says so.
    else if (!unreadable && opts.whenOpens) facts.push({ text: 'No hours listed', tone: 'quiet' })
  }

  if (opts.shul) facts.push({ text: opts.shul.text, tone: opts.shul.tone })

  const travel = travelParts(item)
  if (travel.length > 0) facts.push({ text: travel[0].text, tone: 'plain', distance: true })

  // The items themselves, for a tags field the admin opted in
  // (showCountInHeader): "Wine, challah, deli, cheese", or "Pretzel buns,
  // donuts, brie +3". Names say far more than "12 kosher items" did.
  const itemsField = fields.find((f) => f.type === 'tags' && f.showCountInHeader)
  const items = itemsField ? rowItems(item, itemsField.key) : null
  // A badge saying what the items already say ("Kosher Items" beside a list
  // of kosher items) is left out, but only that value: "Kosher store"
  // says something the items don't, and stays.
  const repeats = (field: CategoryField, label: string) =>
    !!items && field.key === itemsField?.countReplacesKey && saysTheSame(label, itemsField)

  for (const f of orderedBadgeFields(category, opts.badgeOrder)) {
    if (f.key === opts.omitKey || opts.omitKeys?.includes(f.key)) continue
    const present = f.type === 'boolean' ? !!item[f.key] : selectValues(item[f.key]).length > 0
    if (!present) continue
    const values = f.type === 'select' ? selectValues(item[f.key]) : [f.filterLabel ?? f.label]
    for (const v of values) {
      // The option's current label, so a renamed option shows at once.
      const text = f.options?.find((o) => o.value === v)?.label ?? v
      if (repeats(f, text)) continue
      // A hechsher's caveat is the row's third line now (listingRowNote),
      // where a phone can read it; a hover title was all it had.
      facts.push({ text, tone: 'plain', badge: true })
    }
  }

  // A hospital with bikur cholim help listed says so (the user, Dec 12);
  // one without says nothing.
  if (fields.some((f) => isBikurCholimField(f) && Array.isArray(item[f.key]) && (item[f.key] as unknown[]).length > 0)) {
    facts.push({ text: 'Bikur cholim', tone: 'plain', badge: true })
  }

  // A store's items, how many, not their names (the user, Dec 12: names
  // get cut off and are a lot to take in): "10 kosher items". A
  // restaurant's dishes by name, the first three: what you can eat there
  // is what a row is read for, and most people never open the place (the
  // user, Dec 16). Its own short description says it first when it has one
  // (GenericListingCard). A search that finds a dish names it on the row
  // instead (see `found`).
  if (items) {
    if (isDishes(itemsField!)) facts.push({ text: rowItems(item, itemsField!.key, 3)!, tone: 'plain', ownLine: true, names: rowItemNames(item, itemsField!.key, 3)! })
    else facts.push({ text: itemCount(item, itemsField!), tone: 'plain', ownLine: true })
  }

  return facts
}


function orderedBadgeFields(category: CategoryConfig, order: string[] | null | undefined): CategoryField[] {
  const fields = rowBadgeFields(category)
  if (!order?.length) return fields
  const at = (f: CategoryField) => {
    const i = order.indexOf(f.key)
    return i === -1 ? order.length : i
  }
  return [...fields].sort((a, b) => at(a) - at(b))
}

/** The row's badge fields, the one that tells the page's places apart
 *  least going last. A phone's facts line shows only whole facts and drops
 *  them from its end, so on Food "Restaurant" (most places) goes before
 *  "Parve" does. A field's share is how many of the places have its most
 *  common value; a tie keeps the admin's order. */
export function badgeOrderByShare(category: CategoryConfig, items: DirectoryResource[]): string[] {
  const share = (f: CategoryField) => {
    const counts = new Map<string, number>()
    for (const item of items) {
      const values = f.type === 'boolean' ? (item[f.key] ? ['yes'] : []) : selectValues(item[f.key])
      for (const v of new Set(values)) counts.set(v, (counts.get(v) ?? 0) + 1)
    }
    return Math.max(0, ...counts.values())
  }
  const fields = rowBadgeFields(category).map((f, i) => ({ key: f.key, share: share(f), i }))
  return fields.sort((a, b) => a.share - b.share || a.i - b.i).map((f) => f.key)
}

/** Whether a badge's value says what an items field already does: every
 *  word of "Kosher Items" is in "Kosher items available". */
export function saysTheSame(label: string, itemsField: CategoryField): boolean {
  const known = new Set(wordsOf(`${itemsField.label} ${itemsField.countLabel ?? ''}`))
  return wordsOf(label).every((w) => known.has(w))
}

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g)?.map((w) => w.replace(/s$/, '')) ?? []

/** "10 kosher items", sometimes ones included; the noun is the field's
 *  countLabel. */
export function itemCount(item: DirectoryResource, field: CategoryField): string {
  const n = selectValues(item[field.key]).filter((v) => v.trim()).length + selectValues(item[`${field.key}_sometimes`]).filter((v) => v.trim()).length
  const noun = (field.countLabel ?? 'item').trim() || 'item'
  return `${n} ${n === 1 ? noun : `${noun}s`}`
}

/** "Wine, challah, deli, cheese" or "Pretzel buns, donuts, brie +3": up to
 *  four named, or three and how many more. With `most` set otherwise (a
 *  row's dishes, 3), that many and how many more. Items a place has only
 *  sometimes come after, marked. See itemCase for the capitals. */
export function rowItems(item: DirectoryResource, key: string, most = 4): string | null {
  const parts = rowItemNames(item, key, most)
  if (!parts) return null
  const text = parts.shown.join(', ')
  return parts.more > 0 ? `${text} +${parts.more}` : text
}

/** rowItems' names, each as it reads, and how many more there are. */
export function rowItemNames(item: DirectoryResource, key: string, most = 4): { shown: string[]; more: number } | null {
  const names = (k: string) => selectValues(item[k]).map((v) => v.trim()).filter(Boolean)
  const all = [...names(key).map((name) => ({ name, sometimes: false })), ...names(`${key}_sometimes`).map((name) => ({ name, sometimes: true }))]
  if (all.length === 0) return null
  const shown = all.length <= most ? all : all.slice(0, most === 4 ? 3 : most)
  return { shown: shown.map((v, i) => `${itemCase(v.name, i === 0)}${v.sometimes ? ' (sometimes)' : ''}`), more: all.length - shown.length }
}

/** How an item reads mid-line. Items are often typed in Title Case
 *  ("Cheddar Cheese"), which isn't how anyone writes a list, so an item with
 *  every word capitalised is lowercased; one with only some ("Pas Yisroel
 *  bread") has a name in it and is left alone, as is an abbreviation (OU).
 *  The first item starts with a capital. */
function itemCase(item: string, first: boolean): string {
  const parts = item.split(' ')
  const isAbbrev = (w: string) => w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)
  const titleCase = parts.every((w) => isAbbrev(w) || /^[A-Z][^A-Z]*$/.test(w))
  const cased = titleCase ? parts.map((w) => (isAbbrev(w) ? w : w.toLowerCase())).join(' ') : item
  return first ? cased[0].toUpperCase() + cased.slice(1) : cased
}

export type RowNote = {
  text: string
  tone: 'caution' | 'quiet' | 'quote'
  /** Something off (a caveat, nobody confirmed), which every row shows;
   *  or the admin's own note, which only a category page's row does (other
   *  lists show that note their own way). */
  kind: 'exception' | 'note'
  title?: string
}

/** A row's third line, which only something out of the ordinary gets: a
 *  hechsher that doesn't cover everything, or nobody having confirmed the
 *  listing. Failing those, a short note the admin put on the row (a hotel's
 *  "Electronic keys, but reception will open the door"). One line at most,
 *  the most important first.
 *
 *  `flagUnconfirmed` is the category's call (see GenericDirectory): a row
 *  says "Not confirmed by anyone yet" only where most of its list is vouched
 *  for. Where most isn't, every row would say it, and a line on every row
 *  tells nobody anything. */
export function listingRowNote(
  item: DirectoryResource,
  category: CategoryConfig,
  now: Date | null,
  opts: {
    flagUnconfirmed?: boolean
    /** The shul's own note on its davening (see shulRowByShul). */
    shulNote?: string
  } = {},
): RowNote | null {
  const fields = category.detailFields
  // Whether or not the hechsher itself is on the second line.
  for (const f of fields) {
    if (!f.caveat || !item[f.caveat.flagField]) continue
    const present = f.type === 'boolean' ? !!item[f.key] : selectValues(item[f.key]).length > 0
    if (!present) continue
    // The opened listing's own words for it. Not the flag field's label:
    // that's the form's question, and a form may ask it the other way round
    // ("Everything here is kosher?"). What isn't kosher, when someone wrote
    // it, on hover and in the opened listing.
    const note = String(item[f.caveat.noteField] ?? '').trim()
    // Drinks or food, as a person picked it (the user, Dec 7).
    const kindField = f.caveat.kindField ? fields.find((k) => k.key === f.caveat!.kindField) : undefined
    const picked = kindField ? selectValues(item[kindField.key])[0] : undefined
    const kind = picked ? (kindField!.options?.find((o) => o.value === picked)?.label ?? picked) : undefined
    return { text: caveatLine(kind), tone: 'caution', kind: 'exception', title: note || undefined }
  }

  // Minyan times come from the community, never from Google, so a shul's
  // are unconfirmed until a person confirms them, whatever Google synced.
  const minyanKeys = fields.filter((f) => f.type === 'minyanim').map((f) => f.key)
  const hasTimes = minyanKeys.some((k) => Array.isArray(item[k]) && (item[k] as unknown[]).length > 0)
  // The times' own date (the user, Oct 23: a date is the date of what it's
  // beside), not another box's.
  if (!hasTimes && opts.flagUnconfirmed && now && !isVouchedFor(item, now)) return { text: 'Not confirmed by anyone yet', tone: 'quiet', kind: 'exception' }
  // The shul's own words about the minyan the row names: "Zoom", "call to
  // confirm". An exception: it changes whether to go.
  if (opts.shulNote) return { text: opts.shulNote, tone: 'quiet', kind: 'exception' }

  return adminRowNote(item, fields)
}

/** The short note an admin put on the row, if any. */
function adminRowNote(item: DirectoryResource, fields: CategoryField[]): RowNote | null {
  const noteField = thirdLineFields(fields).find((f) => String(item[f.key] ?? '').trim())
  if (!noteField) return null
  const text = String(item[noteField.key]).trim()
  // A longer note is someone's report of the place, and quoted as one; a
  // short tagline ("Vegan pizzeria") is just said.
  return noteField.type === 'textarea' ? { text: `“${text}”`, tone: 'quote', kind: 'note' } : { text, tone: 'quiet', kind: 'note' }
}

/** A row's notes, one line each: listingRowNote's, except that "Not
 *  everything here is kosher" no longer hides the place's short
 *  description (a tester, Dec 6: the type line went missing on those rows).
 *  The description comes first and the caveat at the bottom, under it (the
 *  user, Dec 7, undoing Dec 6's caveat-first). */
export function listingRowNotes(...args: Parameters<typeof listingRowNote>): RowNote[] {
  const first = listingRowNote(...args)
  if (!first) return []
  if (first.tone !== 'caution') return [first]
  const description = adminRowNote(args[0], args[1].detailFields)
  return description ? [description, first] : [first]
}

/** Tonight's candle lighting in minutes since midnight, when it's tonight:
 *  a Friday's, or erev Yom Tov's. Null any other day, or before the day's
 *  zmanim (or the time) have arrived. Read on the place's clock, the one
 *  its hours are posted in, so "closes before candles" compares like with
 *  like on a device set to another timezone. */
export function candlesToday(zmanim: ZmanimData | null | undefined, now: Date | null, timezone: string = HOURS_TIMEZONE): number | null {
  if (!zmanim || !now) return null
  const today = zmanimDate(now.getTime(), timezone)
  const lightings = [zmanim.shabbos.candleLighting, ...(zmanim.holidayPeriod?.candleLightings ?? [])]
  for (const entry of lightings) {
    const at = entry?.iso ? Date.parse(entry.iso) : NaN
    if (Number.isFinite(at) && zmanimDate(at, timezone) === today) return dayAndMinutesInTimezone(at, timezone).minutes
  }
  return null
}

/** Whether anyone stands behind a listing now: someone confirmed something
 *  on it (a person, or a check that read it), or Google refreshed it in the
 *  last two weeks. The nightly sync touches every
 *  place Google still knows, so a fortnight without one means Google has
 *  lost it. */
export function isVouchedFor(item: DirectoryResource, now: Date): boolean {
  if (confirmedAnywhere(item)) return true
  const synced = item.googleSyncedAt ? Date.parse(item.googleSyncedAt) : NaN
  return Number.isFinite(synced) && now.getTime() - synced < 14 * 24 * 60 * 60 * 1000
}

/** "Shlomo's Fish Market" → "SF"; "ALDI" → "AL"; "The Kosher Grill" → "KG". For a
 *  listing with no photo of its own: a place is told apart by its name, and
 *  the category's icon repeated down a list of one category tells nothing. */
export function initialsOf(name: string): string {
  const all = name.replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const words = all.length > 1 && all[0].toLowerCase() === 'the' ? all.slice(1) : all
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}
