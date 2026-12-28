import { listingLineFields } from './cardLines'
import { fieldIsVisible, resolveCapabilities, selectValues, type CategoryConfig, type CategoryField } from './categories'
import { ui } from './uiConfig'
import { dayRangesText, placeClock, fmt12, getOpenStatus, hasAnyHours, isStructuredHours, DAY_KEYS, dayLabel, type DayKey, type DayHours } from './hours'

const short = (k: DayKey) => dayLabel(k).slice(0, 3)
import { haversineMiles, milesText } from './geo'
import { rowBadgeFields, saysTheSame } from './listingRow'
import { isMinyanim } from './davening'
import { parseWalkLists } from './walkList'
import { basicsIn, boxesOf, boxesWithIds, fixedPlaceOf, mainCardOf, shabbosFieldsOf } from './listingParts'
import { CONTACT_SECTION } from './contactRead'
import { readContacts } from './contacts'
import type { DirectoryResource } from '@/types'

// ── An opened listing ────────────────────────────────────────────────────────
// Every listing opens to the same seven parts, in the same order, whatever
// its category (agreed Sep 30; the canvas's "opened listing" boards):
//
//   1 who and whether   name; kind · where · how far; status now; the facts
//                       that decide it, in the row's words ("Meat · Keystone-K")
//   2 actions           Directions, Call, links, Share: five at most
//   3 the main thing    chosen by what the listing holds (see mainThing)
//   4 details           address, phone, what didn't fit above
//   5 about             the description, with where it came from
//   6 one question      and Suggest an edit
//   7 onward            the nearest in the same category, then all of them
//
// What goes where is worked out here, from the category's fields, never from
// its name, so a category an admin makes tomorrow opens the same way.

/** A field shown as a badge: a boolean or select the admin put in the
 *  header. */
function isBadge(f: CategoryField): boolean {
  return (f.renderAs ?? (f.type === 'boolean' ? 'badge' : 'row')) === 'badge' && (f.type === 'boolean' || f.type === 'select')
}

function optionLabels(f: CategoryField, value: unknown): string[] {
  return selectValues(value).map((v) => f.options?.find((o) => o.value === v)?.label ?? v)
}

/** The tags field a category lists its items in ("Kosher items available"),
 *  when the admin put its count in the row (showCountInHeader). */
export function itemsField(category: CategoryConfig): CategoryField | null {
  return category.detailFields.find((f) => f.type === 'tags' && f.showCountInHeader) ?? null
}

/** The line of facts under a place's name, the same for every page: what
 *  is chosen for a listing (listingLineFields), in the page's own order.
 *  Nothing is picked out by where it sits. The first choice field that
 *  says anything leads; where the place is follows it on the screen; the
 *  rest come after: "Restaurant · Rittenhouse · 0.5 mi · Dairy · IKC", "Orthodox
 *  · Bala Cynwyd · 1.2 mi", "Mikvah · Lower Merion · 2 mi · Women’s · Men’s".
 *  A yes/no field says what a place has, not what it is, so it never
 *  leads; a place nothing says more of leads with its page's name.
 *
 *  Until Dec 27 one field was "the kind": the LAST choice on the page that
 *  carried no caveat, left off the facts and said on a line of its own.
 *  That fitted the order Food's fields were put in on Sep 30 (meat or
 *  dairy, hechsher, then type) and no other: on live's order the kind was
 *  meat, dairy or parve, and a restaurant with a short description said it
 *  nowhere. And an opened listing asked whether its page was a food page
 *  (by its items being called dishes) to lay its top out one of two ways.
 *  The owner: "Did we hardcode this? I thought it's just that the things
 *  will show up on that line", and "I thought these screens are all the
 *  same". One rule, every page. */
function lineOf(item: DirectoryResource, category: CategoryConfig, fields: readonly CategoryField[]): { lead: CategoryField | null; first: string[]; rest: string[] } {
  const items = itemsField(category)
  const hasItems = !!items && selectValues(item[items.key]).length + selectValues(item[`${items.key}_sometimes`]).length > 0
  // Not a badge that only repeats what the items say ("Kosher Items" over
  // a list of kosher items).
  const said = fields
    .map((f) => {
      const labels = f.type === 'boolean' ? (item[f.key] ? [f.filterLabel ?? f.label] : []) : optionLabels(f, item[f.key])
      return { f, labels: labels.filter((l) => !(hasItems && f.key === items!.countReplacesKey && saysTheSame(l, items!))) }
    })
    .filter((x) => x.labels.length > 0)
  const lead = said.find((x) => x.f.type === 'select') ?? null
  return { lead: lead?.f ?? null, first: lead?.labels ?? [], rest: said.filter((x) => x !== lead).flatMap((x) => x.labels) }
}

/** An opened listing's line: what leads it, and what follows where the
 *  place is (lineOf). */
export function listingLine(item: DirectoryResource, category: CategoryConfig): { first: string[]; rest: string[] } {
  const { first, rest } = lineOf(item, category, listingLineFields(category.detailFields))
  return { first: first.length ? first : [category.label], rest }
}

/** For the listing's editor and the admin's preview of a field, which lay
 *  a page out with no place to ask: the choice their rows are built
 *  around, the last choice badge that carries no caveat and isn't the one
 *  an items count replaces. Not what a place's line shows: that is lineOf,
 *  by the page's order. Left as it was on Dec 27, when the line changed:
 *  the editor's rows are their own question. */
export function kindField(category: CategoryConfig): CategoryField | null {
  const replaced = itemsField(category)?.countReplacesKey
  return category.detailFields.findLast((f) => isBadge(f) && f.type === 'select' && !f.caveat && f.key !== replaced) ?? null
}

/** The field that leads this place's line, or null when its page's name does. */
export function leadField(item: DirectoryResource, category: CategoryConfig): CategoryField | null {
  return lineOf(item, category, listingLineFields(category.detailFields)).lead
}

/** What leads this place's line ("Orthodox"), or '' when no choice says
 *  anything: for a line that names the place already. */
export function kindText(item: DirectoryResource, category: CategoryConfig): string {
  return lineOf(item, category, listingLineFields(category.detailFields)).first.join(', ')
}

/** "Restaurant", or the page's own name when nothing says more
 *  ("Mikvah", "WhatsApp Group"). */
export function listingKind(item: DirectoryResource, category: CategoryConfig): string {
  return listingLine(item, category).first.join(', ')
}

/** A place's whole line as a row says it, what leads it first: only what
 *  the admin left on the row, and no page's name in an empty one's place. */
export function rowLine(item: DirectoryResource, category: CategoryConfig): string[] {
  const { first, rest } = lineOf(item, category, rowBadgeFields(category))
  return [...first, ...rest]
}

/** The rest of a place's line, after what leads it: "Meat", "Keystone-K";
 *  a mikvah's "Women’s", "Men’s", "Keilim". */
export function listingFacts(item: DirectoryResource, category: CategoryConfig): string[] {
  return lineOf(item, category, listingLineFields(category.detailFields)).rest
}

/** How far, for the top's grey line, said the way a row says it: "0.3 mi",
 *  always (the user, Dec 12: "either have distance or not"). From the
 *  visitor when they've set a location, otherwise from the community's
 *  centre, which the list's heading names; never "from central
 *  Philadelphia" on the listing itself. */
export function listingDistance(item: DirectoryResource): string | null {
  const miles = item.milesFromAddress ?? item.milesFromCenter
  return miles != null ? milesText(miles) : null
}

/** What on an opened listing has to show when its sheet opens: the buttons
 *  (Dec 12), or a group's Join row. */
export const LISTING_BUTTONS = '[data-testid="listing-actions"],[data-testid="listing-join-row"]'

// ── The main thing ───────────────────────────────────────────────────────────

export type MainThing = 'section' | 'boxes' | 'davening' | 'items' | 'groups' | 'walk' | 'join'

/** What the listing is mostly for. The section an admin named as it comes
 *  first (a hotel's "Shabbos friendly", listingParts.ts), even while it's
 *  empty, so every listing in the category opens the same way; then the
 *  admin's boxes (a hospital's "Who to call", "Kosher food", Oct 6).
 *  Otherwise by what it holds, first that applies: davening times; items; one section per audience (a mikvah's women's,
 *  men's and keilim); the shuls within a walk (a hotel); the one link of a
 *  place with no address (Join a WhatsApp group). Never the hours on their
 *  own (Oct 6): they're one line of the contact box, the week a tap away,
 *  so a school opens on its address, phone and today's hours together.
 *
 *  A category that keeps an item list leads with it even while it's empty
 *  ("Main dishes", "+ Add the first dish"), so every listing in it opens
 *  the same way (agreed Oct 1, Food and Grocery). Not where nobody can add
 *  to it (edits off): an empty list would be a dead end. */
/** `edits`: whether the community takes edits (useContributions). An empty
 *  items list is the main thing only where someone can add to it. */
export function mainThing(item: DirectoryResource, category: CategoryConfig, edits: boolean = ui.contributions.edit): MainThing | null {
  const fields = category.detailFields
  if (mainCardOf(category)) return 'section'
  if (boxesOf(category).length > 0) return 'boxes'
  // Put in Contact or About (the user, Nov 10: "anything takes anything"),
  // it's drawn there, not as the main thing.
  const there = fixedPlaceOf(category)
  const minyanim = fields.find((f) => f.type === 'minyanim' && !there(f.key))
  if (minyanim && isMinyanim(item[minyanim.key]) && (item[minyanim.key] as unknown[]).length > 0) return 'davening'
  const listed = itemsField(category)
  const items = listed && !there(listed.key) ? listed : undefined
  if (items && selectValues(item[items.key]).length + selectValues(item[`${items.key}_sometimes`]).length > 0) return 'items'
  if (items && edits && resolveCapabilities(category.capabilities).edit) return 'items'
  if (audienceGroups(item, category).length > 0) return 'groups'
  if (parseWalkLists(category.walkList).length > 0 && item.geo) return 'walk'
  if (primaryLink(item, category)) return 'join'
  return null
}

/** Where an opened listing asks "Still right?" (agreed Sep 30, trimmed
 *  Oct 6): beside what changes often, in its own box. A shul's times and a
 *  mikvah's hours in each section's own box (each on its own date), a named section ("Who to call first") in
 *  its card, a group's join link in its Join box (not a website's).
 *
 *  What hardly changes isn't dated at all any more. A hechsher's proof is
 *  its certificate, one tap away among the buttons, and "Kosher details
 *  last checked Aug 20" only said when someone last looked at it; meat
 *  stays meat, and when any of it does change someone edits or reports
 *  it. A grocery's items and a restaurant's dishes carry their own dates
 *  and their own "Still here" (itemMarks.ts). Nothing in the header is
 *  ever dated. Null where there's nothing to ask about: no broad "is all of
 *  this right" instead. */
export type ConfirmPlace = { at: 'card'; subject: string } | { at: 'join' } | { at: 'sections' } | { at: 'boxes' }

export function confirmPlace(item: DirectoryResource, category: CategoryConfig, edits: boolean = ui.contributions.edit): ConfirmPlace | null {
  const main = mainThing(item, category, edits)
  if (main === 'section') return { at: 'card', subject: mainCardOf(category)!.label }
  if (main === 'davening') return { at: 'card', subject: 'Times' }
  // Each section's hours in its own box, on its own date (Oct 6): whoever
  // uses the women's mikvah knows its hours, not the keilim's.
  if (main === 'groups') return { at: 'sections' }
  // A hospital's boxes, each on its own date (Oct 6): whoever called the
  // pantry knows the pantry, not the rides.
  if (main === 'boxes') return { at: 'boxes' }
  // A group's Join, not a network's website: "did it open the group?" is
  // a question only a joining link can be asked.
  if (main === 'join') {
    const link = primaryLink(item, category)!
    return /join/i.test(link.field.linkLabel ?? link.field.label) ? { at: 'join' } : null
  }
  return null
}

function hasHours(v: unknown): boolean {
  if (typeof v === 'string') return v.trim() !== ''
  return hasAnyHours(v)
}

/** A place with no address has one link that is the point of it: a
 *  WhatsApp group's Join. The url field the admin put in the row. */

export function primaryLink(item: DirectoryResource, category: CategoryConfig): { field: CategoryField; href: string } | null {
  if (category.hasAddress !== false) return null
  const field = category.detailFields.find((f) => f.type === 'url' && f.showInHeader && String(item[f.key] ?? '').trim())
  return field ? { field, href: String(item[field.key]).trim() } : null
}

// ── Audience groups (a mikvah's women's, men's, keilim) ──────────────────────

export type AudienceGroup = {
  /** The yes/no field saying the place serves this audience. */
  key: string
  /** "Women’s": the field's filter label, as the row says it. */
  label: string
  /** The fields that belong to it and have something in them, in order. */
  fields: CategoryField[]
}

/** One group per audience the listing serves and has something to say
 *  about. An audience with nothing filled in (Keilim ticked, no hours or
 *  notes) is left to the facts line. */
export function audienceGroups(item: DirectoryResource, category: CategoryConfig): AudienceGroup[] {
  const fields = category.detailFields
  const audienceKeys = new Set(fields.map((f) => f.audienceKey).filter((k): k is string => !!k))
  return fields
    .filter((f) => audienceKeys.has(f.key) && !!item[f.key])
    .map((flag) => ({
      key: flag.key,
      label: flag.filterLabel ?? flag.label,
      fields: fields.filter((f) => f.audienceKey === flag.key && filled(f, item[f.key])),
    }))
    .filter((g) => g.fields.length > 0)
}

function filled(f: CategoryField, v: unknown): boolean {
  if (f.type === 'hours') return hasHours(v)
  return String(v ?? '').trim() !== ''
}

// ── Status now ───────────────────────────────────────────────────────────────

export type StatusPart = { text: string; tone: 'open' | 'caution' | 'plain' }

/** For a place with a section per audience: which are open now, each in its
 *  own words ("Men’s open now", "Keilim until 7 PM"). One that isn't open
 *  says nothing rather than guessing when it next is: a mikvah's hours
 *  come with notes (by appointment, Motzei Shabbos) the hours can't say. */
export function audienceStatus(item: DirectoryResource, category: CategoryConfig, now: Date | null): StatusPart[] {
  if (!now) return []
  const parts: StatusPart[] = []
  for (const g of audienceGroups(item, category)) {
    const hoursKey = g.fields.find((f) => f.type === 'hours')?.key
    if (!hoursKey) continue
    const { isOpen, closing } = getOpenStatus(item, [hoursKey], now)
    if (!isOpen) continue
    const until = closing && closing.closeLabel !== '11:59 PM' ? shortTime(closing.closeLabel) : null
    parts.push(
      parts.length === 0
        ? { text: `${g.label} open now`, tone: 'open' }
        : { text: until ? `${g.label} until ${until}` : `${g.label} open`, tone: 'plain' },
    )
  }
  return parts
}

// ── Hours, as a week ─────────────────────────────────────────────────────────

/** "7:00 PM" → "7 PM"; "6:30 PM" stays. */
export function shortTime(label: string): string {
  return label.replace(/:00(?= [AP]M$)/, '')
}

export type WeekLine = { label: string; text: string; isToday: boolean }

/** The week, short: days with the same hours run together ("Sun – Thu,
 *  11 AM – 8 PM"), today on a line of its own unless `keepRuns` (a
 *  mikvah's three weeks, one under another, read better whole). A day saved
 *  as closed says Closed; a day never filled in says so, which isn't the
 *  same thing. Null for hours that aren't structured. */
export function compactWeek(v: unknown, now: Date, { keepRuns = false }: { keepRuns?: boolean } = {}): WeekLine[] | null {
  if (!isStructuredHours(v)) return null
  const hours = v as Partial<Record<DayKey, DayHours>>
  const today = placeClock(now).day
  const text = (k: DayKey) => {
    if (!(k in hours)) return 'No hours listed'
    const d = hours[k]
    return d ? dayRangesText(d, (t) => shortTime(fmt12(t))) : 'Closed'
  }
  const lines: { days: DayKey[]; text: string }[] = []
  for (const k of DAY_KEYS) {
    const t = text(k)
    const last = lines[lines.length - 1]
    if (last && last.text === t && (keepRuns || (k !== today && !last.days.includes(today)))) last.days.push(k)
    else lines.push({ days: [k], text: t })
  }
  return lines.map(({ days, text: t }) => ({
    label:
      days.length === 1
        ? short(days[0])
        : days.length === 2
          ? `${short(days[0])}, ${short(days[1])}`
          : `${short(days[0])} – ${short(days[days.length - 1])}`,
    text: t,
    isToday: days.includes(today),
  }))
}

// ── Onward ───────────────────────────────────────────────────────────────────

/** The places in the same category nearest this one, with how far each is
 *  from it. A category with no addresses (WhatsApp groups) has no nearest:
 *  the others, alphabetically. */
export function nearbyListings(
  item: DirectoryResource,
  items: readonly DirectoryResource[],
  count = 3,
): { item: DirectoryResource; miles: number | null }[] {
  const others = items.filter((o) => o.id !== item.id)
  const from = item.geo
  if (!from) return [...others].sort((a, b) => a.name.localeCompare(b.name)).slice(0, count).map((o) => ({ item: o, miles: null }))
  return others
    .filter((o) => o.geo)
    .map((o) => ({ item: o, miles: haversineMiles(from, o.geo!) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count)
}

// ── Actions ──────────────────────────────────────────────────────────────────

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type ActionSpec =
  | { kind: 'directions' }
  | { kind: 'call' }
  | { kind: 'link'; field: CategoryField; href: string }
  | { kind: 'email'; field: CategoryField; address: string }

/** Tiles a listing's own things can have; Save and Share make five. */
export const ACTION_TILES = 3

/** The tiles under the name, in order: Directions, Call, each link. Save
 *  and Share always follow, so three of these at most (five tiles in all,
 *  board whatsapp-plain-2, Dec 12); the rest are returned as `extra`, for
 *  the details. An email and a certificate are always among the extra: the
 *  hechsher is on the line under the name, its letter in the contact box.
 *  A place's one Join link isn't a tile here: it's the main thing. Set as
 *  location isn't one either (Oct 6): it's a row under the address. A link
 *  the admin put in the contact box (linkInDetails: a hospital's Refuah
 *  page) is always among the extra. A page with no address (an eruv) has
 *  its links as tiles too (Dec 12; they were rows from Nov 30, board S1). */
export function listingActions(item: DirectoryResource, category: CategoryConfig): { buttons: ActionSpec[]; extra: ActionSpec[] } {
  const all: ActionSpec[] = []
  // A place whose box leads (a delivery) comes to you: no Directions.
  const lead = leadBox(item, category)
  if (category.hasAddress !== false && item.address && !lead) all.push({ kind: 'directions' })
  if (category.hasPhone !== false && item.phone) all.push({ kind: 'call' })
  const primary = primaryLink(item, category)?.field.key ?? lead?.field.key
  // A link on the admin's main card is said there, not twice.
  const onCard = new Set(mainCardOf(category)?.fields.map((f) => f.key) ?? [])
  const inDetails: ActionSpec[] = []
  for (const f of category.detailFields) {
    if (f.audienceKey || f.key === primary || onCard.has(f.key)) continue
    const v = String(item[f.key] ?? '').trim()
    if (!v) continue
    if (f.type === 'url') (f.linkInDetails || isCertificateLink(f) ? inDetails : all).push({ kind: 'link', field: f, href: v })
    else if (f.type === 'text' && EMAIL.test(v)) inDetails.push({ kind: 'email', field: f, address: v })
  }
  return { buttons: all.slice(0, ACTION_TILES), extra: [...all.slice(ACTION_TILES), ...inDetails] }
}

export type LeadBox = { title: string; field: CategoryField; href: string | null; text: CategoryField | null }

/** What isn't kosher's heading on the listing: the admin's name for it,
 *  set on the hechsher's caveat (Site → Category pages, its box's row). */
export const caveatTitle = (fields: readonly CategoryField[]) => fields.find((f) => f.caveat)?.caveat?.title?.trim() || 'What isn’t kosher'

/** The box an admin set a link to lead with (CategoryField.leadBox), when
 *  this listing has its link or its text: Mike's Chicken's "Delivery", its
 *  drop-off and cutoff, then Join the group. None where the link isn't
 *  shown (its showIf: not a Scheduled Deliveries place). */
export function leadBox(item: DirectoryResource, category: CategoryConfig): LeadBox | null {
  const values = item as unknown as Record<string, unknown>
  const filled = (f: CategoryField | null | undefined) => !!f && fieldIsVisible(f, values) && String(item[f.key] ?? '').trim() !== ''
  for (const field of category.detailFields) {
    if (field.type !== 'url' || !field.leadBox || !fieldIsVisible(field, values)) continue
    const text = category.detailFields.find((f) => f.key === field.leadBox!.text) ?? null
    const href = filled(field) ? String(item[field.key]).trim() : null
    if (!href && !filled(text)) continue
    return { title: field.leadBox.title.trim() || field.label, field, href, text: filled(text) ? text : null }
  }
  return null
}

// ── How sure ─────────────────────────────────────────────────────────────────

/** A confirmation stays a quiet date for this long, then asks "Still
 *  right?" (agreed Sep 30). */
export const ASK_AFTER_DAYS = 90

/** Whether a confirmation made at `iso` has gone long enough to ask again.
 *  False before the page knows the time (`now` null). */
export function isStale(iso: string, now: number | null): boolean {
  if (now === null) return false
  const at = Date.parse(iso)
  return Number.isFinite(at) && now - at >= ASK_AFTER_DAYS * 86_400_000
}

/** Whether the nightly Google sync keeps any of what the contact box shows
 *  (its phone, website, or hours when they're there), so the box can say
 *  when it was last updated from Google: one date for the box, not a list
 *  of which lines (Oct 6). The description says so in its own box. False
 *  for a listing Google doesn't keep (no place ID any more). */
export function googleKeepsBox(item: DirectoryResource, shown: { hours?: boolean } = {}): boolean {
  if (!item.placeId || !item.googleSyncedAt) return false
  const kept = item.googleFields ?? []
  return (
    (kept.includes('phone') && !!item.phone) ||
    (kept.includes('website') && !!String(item.website ?? '').trim()) ||
    (kept.includes('hours') && !!shown.hours)
  )
}

/** A website as people say it: "judahkosher.com", no scheme or "www.";
 *  null for something that isn't a web address. */
export function siteName(href: string): string | null {
  try {
    return new URL(href).hostname.replace(/^www\./, '') || null
  } catch {
    return null
  }
}

/** A link that's the place's website, not a menu or a form. */
export function isWebsite(field: CategoryField): boolean {
  return field.key === 'website' || /website/i.test(field.linkLabel ?? field.label)
}

/** A link to a place's kosher certificate (Food's "Kosher Certification
 *  URL"), by what it's called, as its button's rosette is chosen: the
 *  editor asks for it with the hechsher, not with the website. */
export function isCertificateLink(field: CategoryField): boolean {
  const words = `${field.key} ${field.linkLabel ?? field.label}`.toLowerCase()
  return field.type === 'url' && !/website/.test(words) && /certif|hechsher|kosher/.test(words)
}

/** A note's first sentence, and what's left after it: a mikvah section's
 *  box shows the first and folds the rest (Oct 6). The first line, when it
 *  ends before any full stop ("Friday: 4:30 AM – 1 hours before Candle
 *  Lighting" over a paragraph). */
export function firstSentence(text: string): { first: string; rest: string } {
  const t = text.trim()
  const line = t.split('\n')[0]
  const sentence = /^[\s\S]*?[.!?](?=\s|$)/.exec(t)?.[0]
  const first = (sentence && sentence.length <= line.length ? sentence : line).trim()
  return { first, rest: t.slice(first.length).trim() }
}

// A box's date: boxDates.ts, which the row's code reads too.
export { sectionConfirmedAt, confirmedByFor, boxDate } from './boxDates'

/** A place's boxes (a hospital's "Who to call", "Kosher food", Oct 6): the
 *  admin's, then any list of contacts in none of them, or in the main card
 *  or the Shabbos card, as a box of its own. Each with its editor row's id
 *  (editorRows), and the key it's dated under (boxConfirmKey). */
export function listingBoxes(item: DirectoryResource, category: CategoryConfig): { id: string; title: string; fields: CategoryField[]; row: string; key: string | null }[] {
  const configured = boxesWithIds(category)
  const named = mainThing(item, category) === 'section' ? mainCardOf(category) : null
  const there = fixedPlaceOf(category)
  const placed = new Set([...configured.flatMap((b) => b.fields.map((f) => f.key)), ...(named?.fields.map((f) => f.key) ?? []), ...(shabbosFieldsOf(category) ?? []).map((f) => f.key), ...category.detailFields.filter((f) => there(f.key)).map((f) => f.key)])
  return [
    ...configured.map((b) => ({ ...b, row: `box:${b.title}` })),
    ...category.detailFields.filter((f) => f.type === 'contacts' && f.renderAs !== 'hidden' && !placed.has(f.key)).map((f) => ({ id: `contacts:${f.key}`, title: f.label, fields: [f], row: `box:${f.key}` })),
  ].map((b) => ({ ...b, key: boxConfirmKey(item, b.fields) }))
}

/** The keys of the boxes holding any of these fields: what a check that
 *  read them dates (Refuah's read of a hospital's contacts). */
export function boxKeysHolding(item: DirectoryResource, category: CategoryConfig, fieldKeys: readonly string[]): string[] {
  const read = new Set(fieldKeys)
  return listingBoxes(item, category).flatMap((b) => (b.key && b.fields.some((f) => read.has(f.key)) ? [b.key] : []))
}

/** Field types the contact box shows as a line of their own: an event's
 *  day and host, a phone, a website, the hours. */
const CONTACT_LINES = new Set<CategoryField['type']>(['when', 'host', 'text', 'tel', 'number', 'url', 'hours'])

/** The boxes holding the fields a source gave, which an admin's approval of
 *  its change as it came dates by that source (Dec 6: an event from BZBI's
 *  calendar said "Not confirmed yet"). Worked out from the page's fields,
 *  so no watch names its box: an admin's box, an audience's section, or
 *  the contact box. Nothing for About, the main card, the Shabbos card or
 *  a big field (a shul's times: those watches name their part). */
export function boxesGiven(item: DirectoryResource, category: CategoryConfig, fieldKeys: readonly string[]): string[] {
  const out = new Set(boxKeysHolding(item, category, fieldKeys))
  const there = fixedPlaceOf(category)
  const elsewhere = new Set([
    ...listingBoxes(item, category).flatMap((b) => b.fields.map((f) => f.key)),
    ...(mainThing(item, category) === 'section' ? (mainCardOf(category)?.fields.map((f) => f.key) ?? []) : []),
    ...(shabbosFieldsOf(category) ?? []).map((f) => f.key),
  ])
  const basics = new Set(basicsIn(category, 'contact').map((f) => f.key))
  for (const key of fieldKeys) {
    if (key === 'address' || key === 'phone') {
      if (basics.has(key)) out.add(CONTACT_SECTION)
      continue
    }
    const f = category.detailFields.find((d) => d.key === key)
    if (!f || f.renderAs === 'hidden' || elsewhere.has(key)) continue
    if (f.audienceKey) out.add(f.audienceKey)
    else if (CONTACT_LINES.has(f.type) && !f.caveat && there(key) !== 'about') out.add(CONTACT_SECTION)
  }
  return [...out]
}

/** The key a box is confirmed under (migration 073): its first list of
 *  contacts with anything in it. Null for a box with none, which isn't
 *  asked about. */
export function boxConfirmKey(item: DirectoryResource, fields: readonly CategoryField[]): string | null {
  return fields.find((f) => f.type === 'contacts' && readContacts(item[f.key]).length > 0)?.key ?? null
}
