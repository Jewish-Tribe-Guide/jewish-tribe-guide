import { selectValues, type CategoryConfig } from './categories'
import { baseName } from './keystoneWatch'
import { draftFieldsOf } from './placeDraft'
import { agencyChoice } from './placeDraftGiven'
import type { ListedPlace } from './placeListRead'
import { notSomewhereToGo, ownWords } from './listHandRules'

export { notSomewhereToGo }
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

export const isPlaceListWatch = (w: Pick<Watch, 'createdBy'>) => w.createdBy === PLACE_LIST_CREATOR

/** submitted_by.name on the cards its watch files: every watch signs
 *  "… (automated)" (activity.ts). */
export const listWatchName = (who: string) => `${who} list (automated)`

/** A name with its branch, spaces and filler gone (kclWatch's compact). */
const compact = (name: string) => baseName(name.split(/\s+\|\s+/)[0]).replace(/ /g, '')

/** Shorter than this and a name starting another tells nothing. */
const MIN_PREFIX = 6

const streetNumber = (address: string | null | undefined) => address?.match(/^\s*(\d+)/)?.[1] ?? null

/** Whether two names are one place's: the same, or one starting the other
 *  ("Made-up Grill" and "Made-up Grill & Bar"). */
export function sameListName(a: string, b: string): boolean {
  const [x, y] = [compact(a), compact(b)]
  if (!x || !y) return false
  return x === y || (Math.min(x.length, y.length) >= MIN_PREFIX && (x.startsWith(y) || y.startsWith(x)))
}

const phoneKey = (p: string | null | undefined) => {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : null
}

/** Two names that could be one place's under another spelling: a word of
 *  its own in both, or the same first letters. Not enough alone. */
const namesNear = (a: string, b: string) => ownWords(a).some((w) => ownWords(b).includes(w)) || (compact(a).length >= 4 && compact(a).slice(0, 4) === compact(b).slice(0, 4))

/** A place as a list or the guide gives it, for telling two as one.
 *  `link`: the list's own page for it; `details`: a guide place's fields,
 *  one of which may hold that page's address. */
export type ListKnown = { name: string; address?: string | null; phone?: string | null; link?: string | null; details?: Record<string, unknown> | null }

/** An address as compared: no http or www, no query, no closing slash. */
const linkKey = (url: string) => url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')

const wholeName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Whether a guide place keeps this list page's address in any of its
 *  fields: the surest sign it is that place, whatever either is called
 *  (Keystone-K's own reader matched by it first, keystoneWatch.ts). No
 *  field is named: any that holds the address counts. */
function holdsLink(details: Record<string, unknown> | null | undefined, link: string | null | undefined): boolean {
  if (!link || !details) return false
  const want = linkKey(link)
  return Object.values(details).some((v) => typeof v === 'string' && /^https?:\/\//i.test(v.trim()) && linkKey(v) === want)
}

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
    const link = byName.get(wholeName(p.name))
    return link ? { ...p, link } : { ...p }
  })
}

/** Whether a place a list names is this one. Measured on Keystone-K's
 *  list against its own reader (Dec 25, scripts/exam/listsNight.mts): by
 *  name alone, 16 places the guide has were called new and 8 called gone,
 *  for a spelling ("Judah Mediterranian Grille"), a shorter name ("Mama's
 *  Falafel"), or a street number one door off ("7878" for "7848"). Its
 *  phone settles nearly all of them. So, in order:
 *  - the list's own page for the place, held in one of the guide place's
 *    fields: that place, whatever either is called;
 *  - the same phone, and names that could be one place's;
 *  - the same name, and no two different street numbers (two branches of
 *    a chain are two places);
 *  - the same street number, and one name's words all in the other's. */
export function sameListPlace(a: ListKnown, b: ListKnown): boolean {
  // The list's own page for it, kept in the guide's place: that place.
  if (holdsLink(b.details, a.link) || holdsLink(a.details, b.link)) return true
  const [pa, pb] = [phoneKey(a.phone), phoneKey(b.phone)]
  if (pa && pb && pa === pb && namesNear(a.name, b.name)) return true
  const [na, nb] = [streetNumber(a.address), streetNumber(b.address)]
  if (sameListName(a.name, b.name)) return !na || !nb || na === nb
  return !!na && na === nb && nameWithin(a.name, b.name)
}

/** One name's words all in the other's: "Mama's Falafel" in "Mama's
 *  Vegetarian Falafel". Kinds count here: at one street number, a deli
 *  and a pizza shop of one name are two places. */
function nameWithin(a: string, b: string): boolean {
  const [x, y] = [a, b].map((n) => baseName(n).split(' ').filter((w) => w.length >= 3))
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length > 0 && short.every((w) => long.includes(w))
}

/** Whether a place the list names is one the guide knows: asked before
 *  Google is, so a list of eighty places the guide has costs no eighty
 *  paid calls a night. */
export function knownByName(place: ListKnown, known: readonly ListKnown[]): boolean {
  return known.some((k) => sameListPlace(place, k))
}

/** Whether a place says this certifier in its page's hechsher field: how
 *  Places counts the places on a list with no reader of its own. */
export function saysCertifier(values: Record<string, unknown>, category: Pick<CategoryConfig, 'detailFields'> | undefined, who: string): boolean {
  const field = category ? draftFieldsOf(category).hechsher : null
  const cert = field ? agencyChoice(who, field.options ?? []) : ''
  return !!field && !!cert && selectValues(values[field.key]).includes(cert)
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
  for (const c of categories) {
    const field = draftFieldsOf(c).hechsher
    const cert = field ? agencyChoice(who, field.options ?? []) : ''
    if (!field || !cert) continue
    for (const l of listings) {
      if (l.category !== c.id || l.status !== 'approved') continue
      if (!saysCertifier(l.details, c, who)) continue
      const has = selectValues(l.details[field.key])
      says.push(l)
      if (places.some((p) => sameListPlace(p, l))) {
        agree.push(l.id)
        continue
      }
      const mine = compact(l.name)
      if (!mine || keys.some((k) => k.startsWith(mine) || mine.startsWith(k))) continue
      const left = has.filter((v) => v !== cert)
      // As the listing keeps it: several choices, or one.
      const value = Array.isArray(l.details[field.key]) ? left : (left[0] ?? '')
      gone.push({ listing: l, details: { ...l.details, [field.key]: value }, cert, left, key: `gone:${l.id}:${JSON.stringify([...left].sort())}` })
    }
  }
  return { says, agree, gone }
}

/** A listing the list names that doesn't say its certifier, with what
 *  approving its card leaves: the listing with the certifier added, and
 *  its Meat, Dairy or Parve where the list gives one and the listing has
 *  none. What Keystone-K's own reader called an update (keystoneWatch.ts);
 *  here for any certifier's list (Dec 25), so that reader can go. */
export type ListAdd<L extends ListListing = ListListing> = { listing: L; details: Record<string, unknown>; cert: string; type: string | null; key: string; /** Only its Meat, Dairy or Parve: it says the certifier already. */ only?: 'type' }

/** The guide's places a list names that don't say its certifier yet. By
 *  name, with the street number as a guard (knownByName): two branches of
 *  a chain are two places. A place that says another certifier keeps it. */
export function listAdds<L extends ListListing>(who: string, places: readonly ListedPlace[], listings: readonly L[], categories: readonly CategoryConfig[]): ListAdd<L>[] {
  const out: ListAdd<L>[] = []
  for (const c of categories) {
    const f = draftFieldsOf(c)
    const cert = f.hechsher ? agencyChoice(who, f.hechsher.options ?? []) : ''
    if (!f.hechsher || !cert) continue
    for (const l of listings) {
      if (l.category !== c.id || l.status !== 'approved') continue
      const listed = places.find((p) => sameListPlace(p, l))
      if (!listed) continue
      if (saysCertifier(l.details, c, who)) {
        // It says the certifier already: only the list's Meat, Dairy or
        // Parve, where the guide has none.
        const kind = f.foodType && selectValues(l.details[f.foodType.key]).length === 0 && listed.food_type ? (f.foodType.options ?? []).find((o) => [o.value, o.label].some((x) => x.trim().toLowerCase() === listed.food_type!.toLowerCase())) : undefined
        if (f.foodType && kind) out.push({ listing: l, details: { ...l.details, [f.foodType.key]: kind.value }, cert, type: kind.value, key: `type:${l.id}:${kind.value}`, only: 'type' })
        continue
      }
      // Where the page shows its hechsher only for one answer of another
      // field (a shop's, only for a Kosher Store) and this place has
      // another answer, the field isn't its to fill: a supermarket with a
      // certified counter is not a kosher store.
      const gate = f.hechsher.showIf
      if (gate && l.details[gate.field] !== undefined && l.details[gate.field] !== '' && l.details[gate.field] !== gate.equals) continue
      const has = selectValues(l.details[f.hechsher.key])
      const details: Record<string, unknown> = { ...l.details, [f.hechsher.key]: Array.isArray(l.details[f.hechsher.key]) || has.length ? [...has, cert] : cert }
      const blank = !f.foodType || selectValues(l.details[f.foodType.key]).length === 0
      const type = f.foodType && blank && listed.food_type ? (f.foodType.options ?? []).find((o) => [o.value, o.label].some((x) => x.trim().toLowerCase() === listed.food_type!.toLowerCase())) : undefined
      if (f.foodType && type) details[f.foodType.key] = type.value
      out.push({ listing: l, details, cert, type: type?.value ?? null, key: `add:${l.id}:${cert}` })
    }
  }
  return out
}

/** The card's note for a certifier to add. */
export function listAddNote(a: ListAdd, who: string, url: string): string {
  if (a.only === 'type') return [`${who}’s list says this place is ${a.type}, and the guide doesn’t say: ${url}`, `Approving sets ${a.type}. Rejecting leaves it as it is, and it isn’t asked again.`].join('\n')
  return [
    `${who}’s list of the places it certifies names this place, and the guide doesn’t say ${a.cert}: ${url}`,
    `Approving adds ${a.cert}${a.type ? `, and ${a.type}` : ''}. Rejecting leaves it as it is, and it isn’t asked again.`,
  ].join('\n')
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
    const cert = agencyChoice(who, f.hechsher.options ?? [])
    if (cert && blank(f.hechsher.key)) {
      details[f.hechsher.key] = cert
      gave.push(f.hechsher.key)
    }
    const type = f.foodType && listed.food_type ? (f.foodType.options ?? []).find((o) => [o.value, o.label].some((x) => x.trim().toLowerCase() === listed.food_type!.toLowerCase())) : undefined
    if (f.foodType && type && blank(f.foodType.key)) {
      details[f.foodType.key] = type.value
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
