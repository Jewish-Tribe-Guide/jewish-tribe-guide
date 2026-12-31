import { hasBikurCholim, type CategoryConfig } from './categories'
import type { City, MikvahLead, ShulLead } from './cityNets'
import { draftFieldsOf, kindOfPage, readDraft } from './placeDraft'

// ── Setting up a new community: what the finder has done, and what it
// found (docs/design.md, step 4; boards W1-W5) ──────────────────────────────
// A community just made has its places looked for on its own. That takes
// longer than one call may run (five minutes), so where it is up to is kept
// (community_setup, migration 139) and each call does a stretch of it. Each
// place found is a waiting suggestion like any other, with a mark: it is
// decided in Add places, not in To do. Pure.

export type FinderStep = 'leads' | 'shuls' | 'lists' | 'mikvahs' | 'hospitals' | 'done'

/** How one thing found ended: a draft, or why it isn't one. */
export type Ended = 'drafted' | 'listed' | 'no-page' | 'not-shown' | 'failed' | 'not-a-list' | 'elsewhere' | 'not-found' | 'no-site'

export type FoundShul = ShulLead & { ended?: Ended; tries?: number; /** Pages its site links that say kosher, or mikvah. */ kosher?: string[]; mikvah?: string[] }
export type FoundList = { url: string; /** Whose site led here. */ by: string; ended?: Ended; who?: string; tries?: number }
export type FoundMikvah = MikvahLead & { ended?: Ended; tries?: number }

export type Finding = {
  step: FinderStep
  city?: City
  shuls: FoundShul[]
  /** Shuls with no website of their own: they wait unseen. */
  noSite: string[]
  lists: FoundList[]
  mikvahs: FoundMikvah[]
  hospitals?: number
  /** What couldn't be asked, for the site owner. */
  failed: string[]
}

export const newFinding = (): Finding => ({ step: 'leads', shuls: [], noSite: [], lists: [], mikvahs: [], failed: [] })

/** Tried this often without ending, a thing is left: it is what the call
 *  keeps being cut off on. */
export const MAX_TRIES = 2

/** What's still to do in a step. */
export function toDo<T extends { ended?: Ended; tries?: number }>(all: readonly T[]): T[] {
  return all.filter((x) => !x.ended && (x.tries ?? 0) < MAX_TRIES)
}

/** The kosher pages to try, one each, those most shuls link first. Two
 *  addresses of one page are one. */
export function listsToTry(shuls: readonly FoundShul[], certifiers: readonly { name: string; urls: readonly string[] }[], most = 12): FoundList[] {
  const key = (u: string) => u.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')
  const found = new Map<string, FoundList & { n: number }>()
  const add = (url: string, by: string) => {
    const had = found.get(key(url))
    if (had) had.n++
    else found.set(key(url), { url, by, n: 1 })
  }
  // A certifier's own site first: its list is the source itself.
  for (const c of certifiers) for (const u of c.urls) add(u, c.name)
  const own = found.size
  for (const s of shuls) for (const u of s.kosher ?? []) add(u, s.name)
  const all = [...found.values()]
  return [...all.slice(0, own), ...all.slice(own).sort((a, b) => b.n - a.n)].slice(0, most).map(({ url, by }) => ({ url, by }))
}

// ── The mark on a place the finder found ───────────────────────────────────

/** `from`: whose word it is on, when that's one body's for the whole group
 *  (a certifier's list, Refuah). `list`: the list's address. `ask`: the
 *  finder has a question about it the draft doesn't say. */
export type SetupMark = { from?: string; list?: string; ask?: boolean }

export function setupMarkOf(payload: unknown): SetupMark | null {
  const m = (payload as { setup?: unknown } | null)?.setup
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null
  const o = m as Record<string, unknown>
  return { ...(typeof o.from === 'string' ? { from: o.from } : {}), ...(typeof o.list === 'string' ? { list: o.list } : {}), ...(o.ask === true ? { ask: true } : {}) }
}

/** Found while setting up, so decided in Add places and nowhere else: To do,
 *  its number, "Sent today" and the morning email leave it out. */
export const isFoundForSetup = (s: { payload: unknown }) => setupMarkOf(s.payload) !== null

// ── Add places: a row for each place found ─────────────────────────────────

export type FoundRow = {
  id: string
  category: string
  name: string
  /** "East Memphis · Bakery · Dairy" */
  line: string
  from: string | null
  list: string | null
  /** Has its davening times. */
  times: boolean
  /** Something about it is to be looked at first, so it starts unticked:
   *  "Add" takes only places with nothing to check. */
  ask: boolean
}

type Waiting = { id: string; payload: unknown }

/** The town, from a full address: "1 Main St, Memphis, TN 38117, USA". */
export function townOf(address: string): string {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean)
  const state = parts.findIndex((p, i) => i > 0 && /^[A-Z]{2}(\s+[\dA-Z -]{3,10})?$/.test(p))
  return state > 0 ? parts[state - 1].replace(/^\d.*$/, '') : ''
}

function labelsOf(category: CategoryConfig, key: string | undefined, value: unknown): string[] {
  if (!key) return []
  const options = category.detailFields.find((f) => f.key === key)?.options ?? []
  const values = Array.isArray(value) ? value : [value]
  return values.filter((v): v is string => typeof v === 'string' && !!v.trim()).map((v) => options.find((o) => o.value === v)?.label ?? v)
}

export function foundRow(s: Waiting, category: CategoryConfig): FoundRow | null {
  const mark = setupMarkOf(s.payload)
  if (!mark) return null
  const p = s.payload as { name?: string; address?: string; details?: Record<string, unknown>; draft?: unknown }
  const f = draftFieldsOf(category)
  const d = p.details ?? {}
  const draft = readDraft(p.draft)
  // A site that posts only this week's times has times too.
  const some = (key: string) => Array.isArray(d[key]) && (d[key] as unknown[]).length > 0
  const times = !!f.minyanim && (some(f.minyanim.key) || some(`${f.minyanim.key}_schedules`))
  const line = [
    townOf(p.address ?? ''),
    ...labelsOf(category, f.denomination?.key, f.denomination && d[f.denomination.key]),
    ...(f.short && typeof d[f.short.key] === 'string' && (d[f.short.key] as string).length <= 30 ? [(d[f.short.key] as string).trim()] : []),
    ...labelsOf(category, f.foodType?.key, f.foodType && d[f.foodType.key]),
    ...(kindOfPage(category) === 'shul' && !times ? ['No times found'] : []),
  ].filter(Boolean)
  const doubt = draft?.look.some((l) => l.kind === 'doubt' || l.key === f.hechsher?.key) ?? false
  return { id: s.id, category: category.id, name: p.name ?? '', line: line.join(' · '), from: mark.from ?? null, list: mark.list ?? null, times, ask: !!mark.ask || doubt || !!draft?.notAShul }
}

export type FoundGroup = { category: string; label: string; icon: string; count: number; /** Where they come from: "From Vaad of Memphis". */ line: string }

/** Shuls, food, mikvahs, then the rest by name: what a guide is made for
 *  first. */
const KIND_ORDER = ['shul', 'food', 'mikvah']
const rank = (c: CategoryConfig) => (KIND_ORDER.indexOf(kindOfPage(c) ?? '') + KIND_ORDER.length + 1) % (KIND_ORDER.length + 1)

function groupLine(rows: readonly FoundRow[], kind: ReturnType<typeof kindOfPage>): string {
  const from = [...new Set(rows.flatMap((r) => (r.from ? [r.from] : [])))]
  if (from.length) return fromLine(from)
  if (kind !== 'shul') return 'Each with its own website'
  // Some post none (the gate, Dec 31), so it says how many do.
  const times = rows.filter((r) => r.times).length
  return times === rows.length ? 'Each with times on its own website' : times ? `${times} with times on their own website` : 'None with times yet'
}

/** Add places' rows; a category switched off has none. */
export function foundGroups(rows: readonly FoundRow[], categories: readonly CategoryConfig[]): FoundGroup[] {
  return categories
    .filter((c) => c.active !== false)
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => {
      const mine = rows.filter((r) => r.category === c.id)
      return { category: c.id, label: c.pluralLabel || c.label, icon: c.icon, count: mine.length, line: groupLine(mine, kindOfPage(c)) }
    })
    .filter((g) => g.count > 0)
}

const STEPS: FinderStep[] = ['leads', 'shuls', 'lists', 'mikvahs', 'hospitals', 'done']

/** Add places' rows with a finder at work or finished: each kind it looks
 *  for says where it is up to, and after, one it found none of says so. */
export function finderRows(rows: readonly FoundRow[], categories: readonly CategoryConfig[], finding: Finding | null, finished: boolean): FoundGroup[] {
  const groups = foundGroups(rows, categories)
  if (!finding) return groups
  const on = categories.filter((c) => c.active !== false)
  const drafted = (all: readonly { ended?: Ended }[]) => all.some((x) => x.ended === 'drafted')
  const at = finished ? STEPS.indexOf('done') : Math.max(STEPS.indexOf(finding.step), STEPS.indexOf('shuls'))
  const looks = [
    { step: 'shuls', category: on.find((c) => kindOfPage(c) === 'shul'), any: drafted(finding.shuls) },
    { step: 'lists', category: on.find((c) => kindOfPage(c) === 'food'), any: drafted(finding.lists) },
    { step: 'mikvahs', category: on.find((c) => kindOfPage(c) === 'mikvah'), any: drafted(finding.mikvahs) },
    // Its category comes with the first one found (cityFinder.ts).
    { step: 'hospitals', category: on.find(hasBikurCholim), any: !!finding.hospitals, label: 'Hospitals' },
  ] as const
  const looked = looks.flatMap((l): FoundGroup[] => {
    if (!l.category && !('label' in l)) return []
    const had = groups.find((g) => g.category === l.category?.id)
    const step = STEPS.indexOf(l.step)
    if (finished && !had && l.any) return []
    const line = finished ? (had?.line ?? 'None found') : step < at ? (had || l.any ? 'Finished' : 'None found') : step === at ? 'Looking now' : 'Next'
    return [{ ...(had ?? { category: l.category?.id ?? l.step, label: l.category ? l.category.pluralLabel || l.category.label : 'Hospitals', icon: l.category?.icon ?? '', count: 0 }), line }]
  })
  const others = groups.filter((g) => !looked.some((l) => l.category === g.category))
  return [...looked, ...others]
}

/** "From Vaad of Memphis", "From Vaad of Memphis and KCL". */
export function fromLine(from: readonly string[]): string {
  if (!from.length) return ''
  return `From ${from.length === 1 ? from[0] : `${from.slice(0, -1).join(', ')} and ${from.at(-1)}`}`
}
