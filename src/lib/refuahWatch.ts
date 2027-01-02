import { readContact, readContacts, contactLine, sectionKey, sectionName, type ContactEntry } from './contacts'

// ─────────────────────────────────────────────────────────────────────────────
// The Refuah watch (Oct 17): a hospital's details were copied from Refuah's
// page once, on Oct 6, and nothing read Refuah again. Now each hospital's
// page is watched, and anything Refuah has that the guide doesn't goes to
// the moderation queue, labelled "From Refuah", the way Keystone-K's list
// is watched. An admin approves each one; approved, the listing's date
// says "From Refuah, Oct 20" (confirmedFrom).
//
// Refuah's pages build themselves in the browser (an empty shell, six words,
// to anything that reads the page itself), from a public data service the
// page calls: one record per hospital, with its liaisons and its services
// by type. The watch asks that service what the page asks it. Daily, one
// request per hospital.
//
// The guide's entries were read from Refuah by the AI reader and reworded
// ("Food Packages To Hospitals, Call To Arrange" became "Food packages to
// hospitals; call to arrange."), so a word-for-word comparison would call
// every entry changed. What's compared is what a visitor acts on: is the
// entry there (by name, or by a phone only it has), and are its phones,
// email and website the same. Wording is left alone.
//
// An entry Refuah no longer has is taken off only if it came from Refuah
// (the user, Oct 22: one added by hand is kept). Entries carry no mark of
// where they came from, so the watch remembers (`refuahHad` on its check):
// every entry it has ever matched to one of Refuah's, by field and name.
// One it remembers that Refuah no longer has is proposed crossed out, "Not
// on Refuah"; one it never matched was added by hand, and is kept.
//
// Dec 1 (board K1): a hospital page has one "Bikur cholim help" field,
// whose sections are Refuah's own kinds of help, so a kind Refuah adds
// ("medical_equipment") is a section the day the watch sees it, with no
// field for anyone to set up. Each entry says its kind (`section`) and,
// when the watch put it there, `source: "Refuah"`. The six fields of Oct 6
// still work the old way until migration 131 has folded them.
//
// Pure: no network, no database. refuahRun.ts runs it.
// ─────────────────────────────────────────────────────────────────────────────

/** submitted_by.name on every suggestion the watch makes. */
export const REFUAH_WATCH_NAME = 'Refuah (automated)'
export const REFUAH_NAME = 'Refuah'
export const REFUAH_SITE = 'https://refuah.com/'

/** The data service Refuah's own pages read from. */
export const REFUAH_DATA_URL = 'https://veracious-panther-907.convex.cloud/api/query'

/** The hospital a Refuah page is for: refuah.com/hospitals/<id>. Null for
 *  any other page (Refuah's search, its home page, another site). */
export function refuahHospitalId(url: string): string | null {
  try {
    const u = new URL(url)
    if (!/(^|\.)refuah\.(com|lrbcol\.org)$/i.test(u.hostname)) return null
    const m = /^\/hospitals\/([a-z0-9]{20,40})\/?$/i.exec(u.pathname)
    return m ? m[1] : null
  } catch {
    return null
  }
}

export type RefuahPerson = { name?: string; info?: string; phone1?: string; phone2?: string; email?: string }
export type RefuahService = RefuahPerson & { type?: string }
export type RefuahHospital = { _id?: string; name?: string; liaisons?: RefuahPerson[]; services?: RefuahService[] }

/** Whether Refuah has anything for the hospital to agree with: a record
 *  with no liaisons or services (Penn Presbyterian, Oct 17) matches the
 *  guide only by having nothing, so it doesn't date the listing. */
export function refuahHasEntries(record: RefuahHospital): boolean {
  return (record.liaisons?.length ?? 0) + (record.services?.length ?? 0) > 0
}

/** Which of the guide's hospital fields each kind of Refuah entry goes in
 *  (the fields set up Oct 6 on Refuah's sections). A kind not here goes in
 *  "miscellaneous" ("Also"). */
const FIELD_FOR_TYPE: Record<string, string> = {
  pantry: 'pantry',
  food_packages: 'food_packages',
  accommodations: 'accommodations',
  transportations: 'transportation',
  transportation: 'transportation',
}
export const LIAISONS_KEY = 'liaisons'
const OTHER_KEY = 'miscellaneous'

/** The section a kind of Refuah entry is, in the one field: Refuah's own
 *  kind, its "other" as Also. */
export function refuahKind(type: string | undefined): string {
  return sectionKey(String(type ?? '').toLowerCase())
}

/** One of Refuah's entries as the guide keeps it. Its "info" is a few
 *  "Label: value" lines ("Directions: …", "Organization: …", "Coordinated
 *  By: …", "Web: …", "Servicing: Monsey") and free text, which is the note. */
export function refuahEntry(p: RefuahPerson, opts: { liaison?: boolean; from?: boolean } = {}): ContactEntry | null {
  const raw: Record<string, unknown> = { name: p.name, phones: [p.phone1, p.phone2].filter(Boolean), email: p.email }
  const notes: string[] = []
  for (const line of String(p.info ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    if (opts.liaison) {
      notes.push(line)
      continue
    }
    const m = /^(directions|organization|coordinated by|contact|web|website|email|servicing)\s*:\s*(.+)$/i.exec(line)
    const servicing = !m && /^servicing\s+(.+)$/i.exec(line)
    const label = m ? m[1].toLowerCase() : servicing ? 'servicing' : null
    const value = m ? m[2].trim() : servicing ? servicing[1].trim() : line
    if (label === 'directions') raw.name = raw.name ? `${raw.name}, ${value}` : value
    else if (label === 'organization' || label === 'coordinated by' || label === 'contact') raw.who = value
    else if (label === 'web' || label === 'website') raw.web = value
    else if (label === 'email') raw.email = value
    else if (label === 'servicing' && opts.from) raw.from = value
    else notes.push(value)
  }
  // A liaison's info is the person ("Mrs. Schwartz").
  if (opts.liaison) raw.who = notes.splice(0).join(' ')
  if (notes.length) raw.note = notes.join(' ')
  return readContact(raw)
}

/** A hospital's record, as entries for each of the guide's fields. Only
 *  fields the category has (`keys`); a kind with nowhere to go is left out.
 *  With `sectioned` (the one bikur cholim field's key), every entry goes in
 *  it, under its kind. */
export function refuahFields(h: RefuahHospital, keys: ReadonlySet<string>, fromKeys: ReadonlySet<string> = new Set(), sectioned?: string): Record<string, ContactEntry[]> {
  const out: Record<string, ContactEntry[]> = {}
  if (sectioned) {
    if (!keys.has(sectioned)) return out
    const list: ContactEntry[] = []
    const put = (e: ContactEntry | null, section: string) => e && list.push({ ...e, section, source: REFUAH_NAME })
    for (const l of h.liaisons ?? []) put(refuahEntry(l, { liaison: true }), LIAISONS_KEY)
    for (const s of h.services ?? []) put(refuahEntry(s, { from: fromKeys.has(sectioned) }), refuahKind(s.type))
    if (list.length) out[sectioned] = list
    return out
  }
  const add = (key: string, e: ContactEntry | null) => {
    if (!e || !keys.has(key)) return
    ;(out[key] ??= []).push(e)
  }
  for (const l of h.liaisons ?? []) add(LIAISONS_KEY, refuahEntry(l, { liaison: true }))
  for (const s of h.services ?? []) {
    const key = FIELD_FOR_TYPE[String(s.type ?? '').toLowerCase()] ?? OTHER_KEY
    add(key, refuahEntry(s, { from: fromKeys.has(key) }))
  }
  return out
}

const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const digits = (p: string) => p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
const phoneSet = (e: ContactEntry) => new Set((e.phones ?? []).map(digits).filter(Boolean))
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x))
const sameWeb = (a: string, b: string) => loose(a.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')) === loose(b.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))

/** How the watch remembers an entry came from Refuah: its field, and its
 *  name, loosely. */
export const refuahEntryId = (key: string, e: Pick<ContactEntry, 'name'>) => `${key}:${loose(e.name)}`

/** The guide's entry that's Refuah's: the same name, or failing that a
 *  phone only one of the guide's entries has. */
function matchOf(r: ContactEntry, guide: ContactEntry[], taken: Set<number>): number {
  const byName = guide.findIndex((g, i) => !taken.has(i) && loose(g.name) === loose(r.name))
  if (byName >= 0) return byName
  for (const p of phoneSet(r)) {
    const having = guide.map((g, i) => (!taken.has(i) && phoneSet(g).has(p) ? i : -1)).filter((i) => i >= 0)
    const elsewhere = guide.filter((g) => phoneSet(g).has(p)).length
    if (having.length === 1 && elsewhere === 1) return having[0]
  }
  return -1
}

/** Each of Refuah's entries with the guide's it matches (-1, none). In
 *  the one sectioned field, the same name in the same section first (the
 *  Bikur Cholim of Philadelphia is under four kinds), then as before. */
function pairs(ours: ContactEntry[], theirs: readonly ContactEntry[], sectioned = false): { r: ContactEntry; i: number }[] {
  const taken = new Set<number>()
  const found: number[] = theirs.map(() => -1)
  if (sectioned)
    theirs.forEach((r, n) => {
      const i = ours.findIndex((g, j) => !taken.has(j) && sectionKey(g.section) === sectionKey(r.section) && loose(g.name) === loose(r.name))
      if (i >= 0) taken.add((found[n] = i))
    })
  return theirs.map((r, n) => {
    let i = found[n]
    if (i < 0) {
      i = matchOf(r, ours, taken)
      if (i >= 0) taken.add(i)
    }
    return { r, i }
  })
}

/** How the watch remembers an entry of the one sectioned field: its
 *  section and name, so "miscellaneous:medicalsupplies" from before the
 *  fields were folded still names the same entry. */
const sectionedId = (e: Pick<ContactEntry, 'name' | 'section'>) => refuahEntryId(sectionKey(e.section), e)

/** An entry's line without its section, for a card line that names it. */
const bareLine = (e: ContactEntry) => contactLine({ ...e, section: undefined, source: undefined })

/** The entries the watch now knows came from Refuah: the guide's that
 *  match one of Refuah's now, Refuah's own (for one put on since), and
 *  those it knew before that the guide still has. */
export function refuahHadNow(details: Record<string, unknown>, refuah: Record<string, ContactEntry[]>, had: readonly string[] = [], sectioned?: string): string[] {
  const out = new Set<string>()
  if (sectioned) {
    const ours = readContacts(details[sectioned])
    for (const { r, i } of pairs(ours, refuah[sectioned] ?? [], true)) {
      out.add(sectionedId(r))
      if (i >= 0) out.add(sectionedId(ours[i]))
    }
    for (const e of ours) if (e.source === REFUAH_NAME || had.includes(sectionedId(e))) out.add(sectionedId(e))
    return [...out].sort()
  }
  const keys = new Set([...Object.keys(refuah), ...had.map((h) => h.slice(0, h.indexOf(':')))])
  for (const key of keys) {
    const ours = readContacts(details[key])
    const theirs = refuah[key] ?? []
    for (const { r, i } of pairs(ours, theirs)) {
      out.add(refuahEntryId(key, r))
      if (i >= 0) out.add(refuahEntryId(key, ours[i]))
    }
    for (const e of ours) if (had.includes(refuahEntryId(key, e))) out.add(refuahEntryId(key, e))
  }
  return [...out].sort()
}

export type FieldDifference = {
  key: string
  /** The field as it would be: the guide's entries with Refuah's phones,
   *  email and website, then Refuah's entries it lacks. */
  after: ContactEntry[]
  /** For the card: "+ Darchei Chesed · (845) 425-4070", "Bikur Cholim of
   *  Philadelphia: phone (215) 805-8668 → (215) 805-9000". */
  lines: string[]
  /** The guide's entries Refuah doesn't have and that were added by
   *  hand, by name. Kept. */
  notOnRefuah: string[]
  /** The guide's entries that came from Refuah and that Refuah no longer
   *  has, by name. Taken off in `after`. */
  gone: string[]
}

/** Where a listing differs from Refuah, field by field. Empty when every
 *  entry Refuah has is in the guide with the same phones, email and site,
 *  and none it gave is gone from it. `had`: the entries the watch knows
 *  came from Refuah (refuahHadNow), the only ones it takes off. */
export function compareRefuah(details: Record<string, unknown>, refuah: Record<string, ContactEntry[]>, labels: Record<string, string> = {}, had: readonly string[] = [], sectioned?: string): FieldDifference[] {
  if (sectioned) {
    const d = compareSectioned(details, refuah[sectioned] ?? [], sectioned, had)
    return d ? [d] : []
  }
  const out: FieldDifference[] = []
  const keys = [...new Set([...Object.keys(refuah), ...had.map((h) => h.slice(0, h.indexOf(':')))])]
  for (const key of keys) {
    const theirs = refuah[key] ?? []
    const ours = readContacts(details[key])
    const after: (ContactEntry | null)[] = ours.map((e) => ({ ...e }))
    const lines: string[] = []
    const label = labels[key] ?? key
    const matched = pairs(ours, theirs)
    const taken = new Set(matched.map((p) => p.i).filter((i) => i >= 0))
    for (const { r, i } of matched) {
      if (i < 0) {
        after.push(r)
        lines.push(`+ ${label}: ${contactLine(r)}`)
        continue
      }
      const g = ours[i]
      const e = after[i]!
      const said: string[] = []
      if (r.phones?.length && !sameSet(phoneSet(r), phoneSet(g))) {
        said.push(`phone ${(g.phones ?? []).join(', ') || 'none'} → ${r.phones.join(', ')}`)
        e.phones = r.phones
      }
      if (r.email && r.email.toLowerCase() !== (g.email ?? '').toLowerCase()) {
        said.push(`email ${g.email ?? 'none'} → ${r.email}`)
        e.email = r.email
      }
      if (r.web && !(g.web && sameWeb(g.web, r.web))) {
        said.push(`website ${g.web ?? 'none'} → ${r.web}`)
        e.web = r.web
      }
      if (said.length) lines.push(`${label}, ${g.name}: ${said.join('; ')}`)
    }
    const notOnRefuah: string[] = []
    const gone: string[] = []
    ours.forEach((g, i) => {
      if (taken.has(i)) return
      if (!had.includes(refuahEntryId(key, g))) return void notOnRefuah.push(g.name)
      gone.push(g.name)
      after[i] = null
      lines.push(`− ${label}: ${g.name} (not on Refuah)`)
    })
    if (lines.length === 0) continue
    out.push({ key, after: readContacts(after.filter(Boolean)), lines, notOnRefuah, gone })
  }
  return out
}

/** compareRefuah for the one sectioned field: each line is named by its
 *  section ("+ Medical Equipment: …"); an entry Refuah now has under
 *  another kind moves; one that came from Refuah (its source, or the
 *  watch remembers it) and is gone comes off, one added by hand stays. */
function compareSectioned(details: Record<string, unknown>, theirs: readonly ContactEntry[], key: string, had: readonly string[]): FieldDifference | null {
  const ours = readContacts(details[key])
  const after: (ContactEntry | null)[] = ours.map((e) => ({ ...e }))
  const lines: string[] = []
  const matched = pairs(ours, theirs, true)
  const taken = new Set(matched.map((p) => p.i).filter((i) => i >= 0))
  for (const { r, i } of matched) {
    if (i < 0) {
      after.push(r)
      lines.push(`+ ${sectionName(r.section)}: ${bareLine(r)}`)
      continue
    }
    const g = ours[i]
    const e = after[i]!
    const said: string[] = []
    if (sectionKey(g.section) !== sectionKey(r.section)) {
      said.push(`${sectionName(g.section)} → ${sectionName(r.section)}`)
      e.section = r.section
      e.source = REFUAH_NAME
    }
    if (r.phones?.length && !sameSet(phoneSet(r), phoneSet(g))) {
      said.push(`phone ${(g.phones ?? []).join(', ') || 'none'} → ${r.phones.join(', ')}`)
      e.phones = r.phones
    }
    if (r.email && r.email.toLowerCase() !== (g.email ?? '').toLowerCase()) {
      said.push(`email ${g.email ?? 'none'} → ${r.email}`)
      e.email = r.email
    }
    if (r.web && !(g.web && sameWeb(g.web, r.web))) {
      said.push(`website ${g.web ?? 'none'} → ${r.web}`)
      e.web = r.web
    }
    if (said.length) lines.push(`${sectionName(r.section)}, ${g.name}: ${said.join('; ')}`)
  }
  const notOnRefuah: string[] = []
  const gone: string[] = []
  ours.forEach((g, i) => {
    if (taken.has(i)) return
    if (g.source !== REFUAH_NAME && !had.includes(sectionedId(g))) return void notOnRefuah.push(g.name)
    gone.push(g.name)
    after[i] = null
    lines.push(`− ${sectionName(g.section)}: ${g.name} (not on Refuah)`)
  })
  if (lines.length === 0) return null
  return { key, after: readContacts(after.filter(Boolean)), lines, notOnRefuah, gone }
}

/** The card's note: what Refuah says that the guide doesn't, then what the
 *  guide has that Refuah doesn't (kept). */
export function refuahNote(hospital: string, url: string, diffs: FieldDifference[]): string {
  const kept = diffs.flatMap((d) => d.notOnRefuah)
  return [
    `Refuah’s page for ${hospital} differs from the guide:`,
    diffs.flatMap((d) => d.lines).join('\n'),
    kept.length ? `In the guide, added by hand, not on Refuah (kept): ${kept.join(', ')}` : '',
    url,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** The same suggestion, so one an admin rejected isn't made again until
 *  Refuah changes: the fields it would set, as they'd be. */
export function refuahKey(listingId: string, fields: Record<string, unknown>): string {
  const keys = Object.keys(fields).sort()
  return `${listingId}|${JSON.stringify(keys.map((k) => [k, readContacts(fields[k])]))}`
}

/** A fingerprint of what Refuah says, for the Watches tab's "Changed". */
export function refuahFingerprint(refuah: Record<string, ContactEntry[]>): string {
  return JSON.stringify(Object.keys(refuah).sort().map((k) => [k, refuah[k]]))
}
