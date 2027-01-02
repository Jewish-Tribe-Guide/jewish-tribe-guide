import { selectValues, type CategoryConfig, type CategoryField } from './categories'
import { draftFieldsOf } from './placeDraft'
import { agencyChoice } from './placeDraftGiven'
import type { ListedPlace } from './placeListRead'
import type { Watch } from './watches'

// ── A list of places given in Add's box, kept and read again (Dec 24) ─────
// Until now such a list was read once, when it was given, and never again
// (placeListDraft.ts): a place that joined it later never arrived, and one
// that left it kept its hechsher in the guide with nothing saying so. The
// three lists with readers of their own (Keystone-K's, KCL's, Mekor's)
// were the only ones read nightly.
//
// It is a plain `website` watch marked by who made it, as an events source
// is (eventsSource.ts), so it needs no migration. Its label is whose list
// it is ("Made-up Vaad"), as the Add box named it. Nothing here names an
// agency or a page: whose list it is comes from the watch, and where its
// places go from the page's hechsher field (docs/watches.md, "The one
// idea").
//
// What a night's reading comes to (placeListRun.ts):
// - a place on the list the guide lacks is drafted, as when the list was
//   given;
// - a place in the guide that says this list's certifier and isn't on the
//   list gets one card in To do, to take the certifier off or keep it, as
//   KCL's watch files for a place that says KCL (kclWatch.ts). Only from a
//   list read whole: a place the reader missed is not a place that left.
// Pure.

export const PLACE_LIST_CREATOR = 'place list'

/** A list of places that isn't a kosher certifier's (listOf.ts, Jan 2): a
 *  federation's shuls, a page of mikvahs. Marked apart so nothing that asks
 *  a certifier's list about a place ever asks this one. */
export const DIRECTORY_CREATOR = 'directory list'
export const isDirectoryWatch = (w: Pick<Watch, 'createdBy'>) => w.createdBy === DIRECTORY_CREATOR

export const isPlaceListWatch = (w: Pick<Watch, 'createdBy'>) => w.createdBy === PLACE_LIST_CREATOR

/** submitted_by.name on the cards its watch files: every watch signs
 *  "… (automated)" (activity.ts). */
export const listWatchName = (who: string) => `${who} list (automated)`

/** Whose list filed a card, from how its watch signs ("Made-up Vaad list
 *  (automated)"), or null for any other card. How a list's card is known:
 *  until Dec 30 by three names, Keystone-K's, Mekor Habracha's and KCL's,
 *  so a card from any other list was taken for no list's. */
export function listOfWatchName(name: string | null | undefined): string | null {
  const m = /^(.+) list \(automated\)$/.exec(name ?? '')
  return m ? m[1] : null
}
/** The same, as the database is asked for them. */
export const LIST_WATCH_NAMES_LIKE = '% list (automated)'

import { compact, knownPlaceAmong, sameName, samePlace, wholeName, linkKey, type PlaceKeys } from './placeIdentity'

// The names lists have used for the one identity (placeIdentity.ts).
export const sameListName = sameName
export const sameListPlace = samePlace
export const knownByName = knownPlaceAmong
export type ListKnown = PlaceKeys

/** Each place with the list's own page for it, where its name on the
 *  page is a link to another page of the same site. Code reads the links;
 *  the reader is never asked for an address it could invent. */
export function withListLinks<P extends { name: string }>(places: readonly P[], html: string, base: string): (P & { link?: string })[] {
  const site = (() => {
    try {
      return new URL(base).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  })()
  const plainText = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;|&#039;|&apos;/g, '’').replace(/&#8211;|&ndash;/g, '–').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  const byName = new Map<string, string>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL
    try {
      url = new URL(m[2], base)
    } catch {
      continue
    }
    if (!/^https?:$/.test(url.protocol) || url.hostname.replace(/^www\./, '') !== site || linkKey(url.toString()) === linkKey(base)) continue
    // The whole name as written, branch and all: two branches of one
    // name each have their own page (Rita's at Grant Ave and at Yorktown).
    const key = wholeName(plainText(m[3]))
    if (key && !byName.has(key)) byName.set(key, url.toString())
  }
  return places.map((p) => {
    // The name as written; or, where the reader gave it without what the
    // page adds in brackets ("… (plain pretzels only)"), the one link
    // whose words begin with it or that it begins with.
    const mine = wholeName(p.name)
    const near = mine.length >= 8 ? [...byName.keys()].filter((k) => k.startsWith(mine) || mine.startsWith(k)) : []
    const link = byName.get(mine) ?? (near.length === 1 ? byName.get(near[0]) : undefined)
    return link ? { ...p, link } : { ...p }
  })
}


/** Whether a place says this certifier in its page's hechsher field: how
 *  Places counts the places on a list with no reader of its own. */
export function saysCertifier(values: Record<string, unknown>, category: Pick<CategoryConfig, 'detailFields'> | undefined, who: string): boolean {
  const field = category ? draftFieldsOf(category).hechsher : null
  const cert = field ? agencyChoice(who, field.options ?? []) : ''
  return !!field && !!cert && selectValues(values[field.key]).includes(cert)
}

/** The certifiers a list's row says the place has, as the page's choices.
 *  A certifier's own list names none per row: each place has the list's
 *  (`who`). A list that names one per place (Mekor Habracha's, of the
 *  IKC's places and every other kosher place in town) is whole about its
 *  own certifier and only a mention of the others (docs/design.md): the
 *  others can be added from it and never taken off. A mention of a
 *  certifier that has a list of its own in this guide (`ownLists`) is
 *  that list's to say, and is passed over: Mekor's reader never changed
 *  Keystone-K, for the same reason. */
/** A row that names only certifiers with a list of their own in this
 *  guide: theirs to say, the place itself included. Mekor's list names
 *  Keystone-K's places under other names than Keystone-K's own list does
 *  ("Dining Commons at Penn Hillel" for its "Kosher Dining at the
 *  University of Pennsylvania"), and a place drafted from each is one
 *  place twice (dev, Dec 25). */
export function anothersToSay(place: { agency?: string | null }, ownLists: readonly string[]): boolean {
  const said = (place.agency ?? '').split(/\s*(?:,|;|&|\/|\+|\band\b)\s*/i).map((a) => a.trim()).filter(Boolean)
  const theirs = ownLists.map((o) => ({ value: o }))
  return said.length > 0 && said.every((a) => !!agencyChoice(a, theirs))
}

/** Whether a list names a certifier for its places: most of its rows do.
 *  Until Dec 27 any one row did, and one reading in four gives a single
 *  row of Keystone-K's own list a certifier (its own, from that row's
 *  words): the whole list was then taken for one that names a certifier
 *  per place, its other 47 rows said nothing, and its first night on live
 *  confirmed 1 place of 38 and filed nothing. A list that names them
 *  (Mekor's) does on nearly every row, and names more than one: a list
 *  that says of each place it is under its own supervision names nobody
 *  else, and a row where that wasn't read is its own too (Portland's, Dec
 *  31, a shop left with no certifier). */
export function namesCertifiers(places: readonly { agency?: string | null }[]): boolean {
  const said = places.map((p) => compact(p.agency ?? '')).filter(Boolean)
  return said.length * 2 > places.length && new Set(said).size > 1
}

export function rowCerts(place: { agency?: string | null; unsaid?: boolean }, who: string, options: readonly { value: string; label?: string }[], ownLists: readonly string[] = [], named = false): string[] {
  const own = agencyChoice(who, options)
  // `named`: the list names a certifier for its places. A row of such a
  // list with none read says nothing, and is never given the list's own:
  // one night's reading left a Keystone-K bakery's blank, and it was to
  // be given the IKC (dev, Dec 25).
  // `unsaid`: the page is a guide too, and doesn't say its owner certifies
  // this one (listGuide.ts).
  if (!place.agency?.trim()) return own && !named && !place.unsaid ? [own] : []
  const theirs = new Set(ownLists.map((o) => agencyChoice(o, options)).filter(Boolean))
  const said = place.agency.split(/\s*(?:,|;|&|\/|\+|\band\b)\s*/i).map((a) => agencyChoice(a, options)).filter(Boolean)
  return [...new Set(said)].filter((c) => c === own || !theirs.has(c))
}

export type ListListing = { id: string; name: string; category: string; status: string; details: Record<string, unknown>; address?: string | null; phone?: string | null }

/** A listing that says the list's certifier and isn't on the list, with
 *  what approving its card leaves: the listing without that certifier. */
export type ListGone<L extends ListListing = ListListing> = { listing: L; details: Record<string, unknown>; cert: string; left: string[]; key: string }

/** How the guide's places stand with a list: those that say its certifier
 *  (`says`), those of them the list names (`agree`), and those no name on
 *  it could be (`gone`). One whose name only starts like a list's name, too
 *  short to tell, is neither: it may well be there. */
export function listStanding<L extends ListListing>(who: string, places: readonly ListKnown[], listings: readonly L[], categories: readonly CategoryConfig[]): { says: L[]; agree: string[]; gone: ListGone<L>[] } {
  const says: L[] = []
  const agree: string[] = []
  const gone: ListGone<L>[] = []
  const keys = places.map((p) => compact(p.name)).filter(Boolean)
  const named = namesCertifiers(places as readonly { agency?: string | null }[])
  for (const c of categories) {
    const field = draftFieldsOf(c).hechsher
    const cert = field ? agencyChoice(who, field.options ?? []) : ''
    if (!field || !cert) continue
    for (const l of listings) {
      if (l.category !== c.id || l.status !== 'approved') continue
      if (!saysCertifier(l.details, c, who)) continue
      const has = selectValues(l.details[field.key])
      says.push(l)
      const rows = places.filter((p) => sameListPlace(p, l))
      if (rows.some((p) => rowCerts(p as { agency?: string | null; unsaid?: boolean }, who, field.options ?? [], [], named).includes(cert))) {
        agree.push(l.id)
        continue
      }
      // On a list that names certifiers, with none read for it: the
      // reading said nothing of it this time. Neither confirmed nor gone.
      // The same of one its page names without saying whose it is.
      if (rows.length && rows.every((p) => (p as ListedPlace).unsaid)) continue
      if (named && rows.length && rows.every((p) => !(p as { agency?: string | null }).agency?.trim())) continue
      // On the list, and under another certifier only: the list doesn't
      // say this one of it (the owner, Oct 18: the guide must not say a
      // hechsher where it isn't). Not on it by name at all: gone, unless
      // a name too short to tell could be it.
      const mine = compact(l.name)
      if (!rows.length && (!mine || keys.some((k) => k.startsWith(mine) || mine.startsWith(k)))) continue
      const left = has.filter((v) => v !== cert)
      // As the listing keeps it: several choices, or one.
      const value = Array.isArray(l.details[field.key]) ? left : (left[0] ?? '')
      gone.push({ listing: l, details: { ...l.details, [field.key]: value }, cert, left, key: `gone:${l.id}:${JSON.stringify([...left].sort())}` })
    }
  }
  return { says, agree, gone }
}

/** A place of a list's last read, as its watch keeps it: what tells
 *  which place it is, and what the list says of it. */
export type KeptListPlace = Pick<ListedPlace, 'name' | 'address' | 'phone' | 'city' | 'link' | 'agency' | 'food_types' | 'unsaid'>
export function keptPlace(p: ListedPlace): KeptListPlace {
  const out: KeptListPlace = { name: p.name }
  for (const k of ['address', 'phone', 'city', 'link', 'agency'] as const) if (p[k]?.trim()) out[k] = p[k]
  if (p.food_types?.length) out.food_types = p.food_types
  if (p.unsaid) out.unsaid = true
  return out
}

/** A list's Meat, Dairy or Parve for a place as the page's field holds
 *  them: its choices' own values, or none when the field has no choice
 *  for one of them, or holds one choice and the list names several. */
export function typeChoices(field: CategoryField | null | undefined, types: readonly string[] | undefined): string[] {
  if (!field || !types?.length) return []
  const found = types.map((t) => (field.options ?? []).find((o) => [o.value, o.label].some((x) => x.trim().toLowerCase() === t.toLowerCase()))?.value)
  if (found.some((v) => v === undefined) || (found.length > 1 && !field.multiSelect)) return []
  return found as string[]
}
/** As the field keeps it: a list where it holds several, else a word. */
const typeValue = (field: CategoryField, kinds: readonly string[], had?: unknown) => (field.multiSelect || kinds.length > 1 || (Array.isArray(had) && had.length > 0) ? [...kinds] : kinds[0])

/** A listing the list names that doesn't say its certifier, with what
 *  approving its card leaves: the listing with the certifier added, and
 *  its Meat, Dairy or Parve where the list gives one and the listing has
 *  none or says another. What Keystone-K's own reader called an update (keystoneWatch.ts);
 *  here for any certifier's list (Dec 25), so that reader can go. */
export type ListAdd<L extends ListListing = ListListing> = { listing: L; details: Record<string, unknown>; cert: string; type: string | null; key: string; /** Only its Meat, Dairy or Parve: it says the certifier already. */ only?: 'type'; /** What the guide says now, where the list says another. */ was?: string[] }

/** The guide's places a list names that don't say its certifier yet. By
 *  name, with the street number as a guard (knownByName): two branches of
 *  a chain are two places. A place that says another certifier keeps it. */
export function listAdds<L extends ListListing>(who: string, places: readonly ListedPlace[], listings: readonly L[], categories: readonly CategoryConfig[], ownLists: readonly string[] = []): ListAdd<L>[] {
  const out: ListAdd<L>[] = []
  const named = namesCertifiers(places)
  for (const c of categories) {
    const f = draftFieldsOf(c)
    const cert = f.hechsher ? agencyChoice(who, f.hechsher.options ?? []) : ''
    if (!f.hechsher || !cert) continue
    for (const l of listings) {
      if (l.category !== c.id || l.status !== 'approved') continue
      const listed = places.find((p) => sameListPlace(p, l))
      if (!listed) continue
      // What this row says the place has (its own certifier, where the
      // list names one per place) that the guide doesn't say yet.
      const hasNow = selectValues(l.details[f.hechsher.key])
      const missing = rowCerts(listed, who, f.hechsher.options ?? [], ownLists, named).filter((x) => !hasNow.includes(x))
      if (missing.length === 0) {
        // It says the certifier already: only the list's Meat, Dairy or
        // Parve, where the guide has none, or says another (Dec 30: a
        // place that went from dairy to meat was raised by Keystone-K's
        // own reader and by nothing after it). Each the list names, where
        // the page's field holds several. Not where the guide already
        // says every one the list does: a list saying less is no
        // disagreement.
        const now = f.foodType ? selectValues(l.details[f.foodType.key]) : []
        const kinds = typeChoices(f.foodType, listed.food_types)
        if (f.foodType && kinds.length && !kinds.every((k) => now.includes(k))) {
          out.push({ listing: l, details: { ...l.details, [f.foodType.key]: typeValue(f.foodType, kinds, l.details[f.foodType.key]) }, cert, type: kinds.join(', '), key: `type:${l.id}:${kinds.join('+')}`, only: 'type', ...(now.length ? { was: now } : {}) })
        }
        continue
      }
      // Where the page shows its hechsher only for one answer of another
      // field (a shop's, only for a Kosher Store) and this place has
      // another answer, the field isn't its to fill: a supermarket with a
      // certified counter is not a kosher store.
      const gate = f.hechsher.showIf
      if (gate && l.details[gate.field] !== undefined && l.details[gate.field] !== '' && l.details[gate.field] !== gate.equals) continue
      const has = selectValues(l.details[f.hechsher.key])
      const details: Record<string, unknown> = { ...l.details, [f.hechsher.key]: f.hechsher.multiSelect || Array.isArray(l.details[f.hechsher.key]) || has.length || missing.length > 1 ? [...has, ...missing] : missing[0] }
      const blank = !f.foodType || selectValues(l.details[f.foodType.key]).length === 0
      const kinds = blank ? typeChoices(f.foodType, listed.food_types) : []
      if (f.foodType && kinds.length) details[f.foodType.key] = typeValue(f.foodType, kinds)
      out.push({ listing: l, details, cert: missing.join(', '), type: kinds.join(', ') || null, key: `add:${l.id}:${missing.join('+')}` })
    }
  }
  return out
}

/** The card's note for a certifier to add. */
export function listAddNote(a: ListAdd, who: string, url: string): string {
  if (a.only === 'type' && a.was?.length) return [`${who}’s list says this place is ${a.type}, and the guide says ${a.was.join(', ')}: ${url}`, `Approving changes it to ${a.type}. Rejecting leaves it as it is, and it isn’t asked again.`].join('\n')
  if (a.only === 'type') return [`${who}’s list says this place is ${a.type}, and the guide doesn’t say: ${url}`, `Approving sets ${a.type}. Rejecting leaves it as it is, and it isn’t asked again.`].join('\n')
  return [
    `${who}’s list of the places it certifies names this place, and the guide doesn’t say ${a.cert}: ${url}`,
    `Approving adds ${a.cert}${a.type ? `, and ${a.type}` : ''}. Rejecting leaves it as it is, and it isn’t asked again.`,
  ].join('\n')
}

/** A suggestion about a listing that an admin turned down, from anyone. */
export type Refused = { operation: string; targetId: string | null; payload: Record<string, unknown> | null }

const asSet = (v: unknown) => JSON.stringify([...selectValues(v)].sort())

/** Whether an admin has already turned this down, whoever asked. A no is
 *  about the thing proposed, not about which reader proposed it: moving
 *  Keystone-K's list to this reader would have asked again about six
 *  things refused under the reader written for it (live, Dec 25).
 *  - A new place: one turned down as new, by which place it is.
 *  - A change to a listing: a refused change that would have left one of
 *    its fields as this one would, or (for a hechsher taken off) a
 *    refused removal of the listing. */
export function refusedNew(place: PlaceKeys, refused: readonly Refused[]): boolean {
  return refused.some((r) => {
    const p = r.payload as { name?: unknown; address?: unknown; phone?: unknown; details?: Record<string, unknown> } | null
    return r.operation === 'create' && typeof p?.name === 'string' && samePlace(place, { name: p.name, address: typeof p.address === 'string' ? p.address : null, phone: typeof p.phone === 'string' ? p.phone : null, details: p.details ?? null })
  })
}

export function refusedChange(listing: ListListing, proposed: Record<string, unknown>, refused: readonly Refused[], removes = false): boolean {
  const changed = Object.keys(proposed).filter((k) => asSet(proposed[k]) !== asSet(listing.details[k]))
  return refused.some((r) => {
    if (r.targetId !== listing.id) return false
    if (removes && r.operation === 'delete') return true
    const d = (r.payload as { details?: Record<string, unknown> } | null)?.details
    return r.operation === 'update' && !!d && changed.some((k) => k in d && asSet(d[k]) === asSet(proposed[k]))
  })
}

/** The guide's places whose own page on the list is still linked from
 *  the list's page: on the list, whatever the reader made of its name. A
 *  check of the page itself, by code. Without it a place whose name the
 *  reader gave two ways on two nights ("… Pretzel Factory", with and
 *  without what the page adds in brackets) was called gone one night in
 *  two (the list exam, Dec 25), and approving that card takes a hechsher
 *  off a place that has it. */
export function stillLinked<L extends ListListing>(listings: readonly L[], html: string, base: string): Set<string> {
  const onPage = new Set<string>()
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)) {
    try {
      onPage.add(linkKey(new URL(m[2], base).toString()))
    } catch {}
  }
  onPage.delete(linkKey(base))
  const held = (l: L) => Object.values(l.details).some((v) => typeof v === 'string' && /^https?:\/\//i.test(v.trim()) && onPage.has(linkKey(v)))
  return new Set(listings.filter(held).map((l) => l.id))
}

/** Past this many of its places looking gone at once, it's the page that
 *  changed, not the certifier dropping half its places: nothing is said
 *  to have left (Keystone-K's MIN_ENTRIES, for a list of any size). */
export function tooManyGone(says: number, gone: number): boolean {
  return says >= 4 && gone * 2 > says
}

/** The card's note: what the list lacks, and what each button does. */
export function listGoneNote(f: ListGone, who: string, url: string): string {
  return [
    `The guide says ${f.cert}, and ${who}’s list of the places it certifies no longer has this place by this name: ${url}`,
    'A place the list has under another name looks missing here: check the list, or the place’s own certificate, before approving.',
    f.left.length ? `Approving takes ${f.cert} off; ${f.left.join(', ')} stays. Rejecting keeps ${f.cert}.` : `Approving takes ${f.cert} off, which leaves it with no hechsher named: edit in the right one first. Rejecting keeps ${f.cert}.`,
  ].join('\n')
}

/** What a card this watch filed proposed (ListGone.key), read back, so it
 *  isn't filed twice: once rejected, it stays rejected until the listing's
 *  hechshers change. */
export function listGoneFiled(payload: Record<string, unknown> | null | undefined): { list: string; key: string } | null {
  const g = payload?.listGone as { list?: unknown; key?: unknown } | undefined
  return g && typeof g.list === 'string' && typeof g.key === 'string' ? { list: g.list, key: g.key } : null
}

/** The fingerprint kept for a reading that wasn't whole: read once more the
 *  next night, in case a piece only failed, and then left until the page's
 *  words change, so a list whose own count never agrees doesn't cost an AI
 *  read every night. */
export const partHash = (hash: string) => `part:${hash}`

/** How many of a list's new places one night drafts: the rest wait for the
 *  next night, when the page is read again. */
export const LIST_NEW_PER_NIGHT = 10

// ── A place already waiting that the list names (Dec 24) ──────────────────
// A rehearsal gave three restaurants by name, then their certifier's list.
// The list drafted 79 places with its hechsher and passed over those
// three, which were waiting in To do with "Its site names no certifier":
// a place already waiting was only counted. The list names them too, so
// it says the same of them.

/** A new place waiting in To do, as the run reads it. */
export type WaitingDraft = { id: string; payload: Record<string, unknown>; note?: string | null }

/** The waiting drafts the list names, each with what the list says of it
 *  put in where the draft has nothing: its certifier, where the page's
 *  hechsher has that choice, and its Meat, Dairy or Parve. Marked as the
 *  list's, and no longer something to look at as blank. A fact the draft
 *  has already is left as it is; a draft with nothing to gain isn't
 *  returned. Changes nothing itself. */
export function waitingNamedOnList(who: string, url: string, places: readonly ListedPlace[], waiting: readonly WaitingDraft[], categories: readonly CategoryConfig[]): WaitingDraft[] {
  const out: WaitingDraft[] = []
  for (const w of waiting) {
    const p = w.payload as { name?: string; address?: string; category?: string; details?: Record<string, unknown>; draft?: { sources?: Record<string, unknown>; look?: { key: string; kind: string }[] } }
    const category = categories.find((c) => c.id === p.category)
    const f = category ? draftFieldsOf(category) : null
    if (!p.name || !f?.hechsher) continue
    const listed = places.find((l) => knownByName(l, [{ name: p.name!, address: p.address ?? null }]))
    if (!listed) continue
    const details = { ...(p.details ?? {}) }
    const gave: string[] = []
    const blank = (key: string) => details[key] === undefined || details[key] === null || details[key] === '' || (Array.isArray(details[key]) && (details[key] as unknown[]).length === 0)
    const cert = listed.unsaid ? '' : agencyChoice(who, f.hechsher.options ?? [])
    if (cert && blank(f.hechsher.key)) {
      details[f.hechsher.key] = cert
      gave.push(f.hechsher.key)
      // Where the page shows its hechsher only for one answer of another
      // field (a shop's, only for a kosher store), a place its certifier
      // lists has that answer: said with the certifier, as when a list's
      // own draft is filled (placeDraftRun.ts).
      const gate = f.hechsher.showIf
      if (gate && blank(gate.field)) {
        details[gate.field] = gate.equals
        gave.push(gate.field)
      }
    }
    const kinds = typeChoices(f.foodType, listed.food_types)
    if (f.foodType && kinds.length && blank(f.foodType.key)) {
      details[f.foodType.key] = typeValue(f.foodType, kinds)
      gave.push(f.foodType.key)
    }
    if (gave.length === 0) continue
    // A draft says where each fact came from and what to look at; a place
    // sent some other way has neither, and gets only the facts.
    const draft = p.draft ? { ...p.draft, sources: { ...(p.draft.sources ?? {}), ...Object.fromEntries(gave.map((k) => [k, { from: 'list', url }])) }, look: (p.draft.look ?? []).filter((l) => !(l.kind === 'blank' && gave.includes(l.key))) } : undefined
    out.push({ id: w.id, note: w.note ?? null, payload: { ...w.payload, details, ...(draft ? { draft } : {}) } })
  }
  return out
}

// ── A place that has left a list of places (Jan 2) ────────────────────────
// A certifier's list takes its certificate with it: the guide's place says
// who certifies it, and that is what is compared (listStanding). Nothing on
// a shul says which directory it is in, so what is compared is the list as
// it was last read, kept on its watch (WatchCheck.list.named).

export type NamedRow = { name: string; address?: string; phone?: string }

/** The rows kept: this reading's, and any earlier one not sure to be gone. */
export function keptRows(now: readonly NamedRow[], before: readonly NamedRow[], gone: readonly NamedRow[]): NamedRow[] {
  const row = (r: NamedRow): NamedRow => ({ name: r.name.trim(), ...(r.address?.trim() ? { address: r.address.trim() } : {}), ...(r.phone?.trim() ? { phone: r.phone.trim() } : {}) })
  return [...now, ...before.filter((b) => !gone.includes(b) && !now.some((n) => samePlace(n, b)))].map(row)
}

/** The earlier rows the page no longer has. By the page's own words, and
 *  not only by a reading, which can pass over a line: a name still on the
 *  page hasn't left it. */
export function rowsGone(now: readonly NamedRow[], before: readonly NamedRow[], pageWords: string): NamedRow[] {
  const words = wholeName(pageWords)
  return before.filter((b) => !now.some((n) => samePlace(n, b)) && !words.includes(wholeName(b.name)))
}

/** What a card for a place off a list says. */
export const leftListNote = (who: string, url: string) => `It was on ${who}’s list, and isn’t now: ${url}\nIt may have closed, moved or changed its name.`
