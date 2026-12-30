import { readingMemo, type Readings } from './readingMemo'
import { dayInTimezone } from './isoDay'
import { randomUUID } from 'node:crypto'
import type { CategoryConfig } from './categories'
import { contactFields, readContacts as readPageContacts } from './contactRead'
import { websiteKeyOf } from './googleJob'
import { searchHoursPages } from './hoursJobRun'
import { kosherListName, type KeptList } from './kosherJob'
import { isCertificateLink } from './fieldParts'
import { listAdds, sameListPlace, saysCertifier, type ListListing } from './placeListWatch'
import { pageFingerprint, readListingPage, readPageFor } from './listingPageRun'
import { pageRenderer } from './renderPage'
import type { Render } from './menuReader'
import { pageReadsFor } from './listingPageWatch'
import type { CommunityPlace } from './shulWeekReading'
import { MENU_LINK_KEY } from './menuLink'
import { dishKinds, readPlaceMenuPages } from './menuPlaceRead'
import { isBikurCholimField, sectionedBikurCholimOf, selectValues } from './categories'
import { matchRefuah } from './refuahMatch'
import { readRefuahHospital, readRefuahNear } from './refuahRun'
import { refuahFields, refuahHospitalId } from './refuahWatch'
import { readEruvEmail } from './eruvEmail'
import { latestEmailFrom, type EmailLook } from './latestEmail'
import { newsletterText } from './newsletter'
import { attachmentSource } from './newsletterRun'
import type { DirectoryResource } from '@/types'

// ── Read now (boards *13): a place not added yet, read while it's added ──────
// The same readers the watches use, told of a listing that doesn't exist yet,
// and what they read goes back to the screen to fill in. Nothing here saves
// anything: no watch, no submission, no stored reading. Add listing reads the
// place again as a real one (AddPlace.tsx).

export type ReadNowDraft = { name: string; address: string; phone: string; details: Record<string, unknown>; coords?: { lat: number; lng: number } | null }
/** What was read, to fill in; or why there's nothing. */
/** `pages`: the pages that were opened and read for it, and which job's
 *  they are: kept with the place, so upkeep reads the page its times came
 *  from and doesn't go looking for it again (Dec 27). */
export type ReadNowAnswer = { state: 'done'; phone?: string; details: Record<string, unknown>; pages?: { url: string; job: 'hours' | 'times'; /** The page's fingerprint as it was read, when it gave something: its baseline. */ hash?: string; /** What the reader made of it, as the nightly watch keeps a page's readings (readingMemo.ts). */ readings?: Readings }[] } | { state: 'none' | 'failed' | 'not-found' }
/** An email looked for (boards *14). */
export type EmailNowAnswer =
  | { state: 'no-answer' }
  | { state: 'no-email'; account: string | null }
  | { state: 'no-times'; on: string; account: string | null }
  | { state: 'found'; on: string; account: string | null; phone?: string; details: Record<string, unknown> }

/** As much of a page's reading as is new. */
const MAX_PAGES = 3

function blank(category: CategoryConfig, draft: ReadNowDraft): DirectoryResource {
  return { id: randomUUID(), category: category.id, name: draft.name, anchorId: 'all', distance: 0, address: draft.address, phone: draft.phone || undefined, ...draft.details } as DirectoryResource
}

const websiteOf = (category: CategoryConfig, draft: ReadNowDraft) => {
  const key = websiteKeyOf(category)
  const v = key ? draft.details[key] : null
  return typeof v === 'string' ? v.trim() : ''
}

function answer(draft: ReadNowDraft, phone: string, details: Record<string, unknown>): ReadNowAnswer {
  const changed = Object.fromEntries(Object.entries(details).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(draft.details[k])))
  const newPhone = phone && phone !== draft.phone ? phone : null
  if (!newPhone && Object.keys(changed).length === 0) return { state: 'none' }
  return { state: 'done', ...(newPhone ? { phone: newPhone } : {}), details: changed }
}

/** A shul's or a mikvah's page, or the pages its website has for them. */
export async function readPageNow(category: CategoryConfig, draft: ReadNowDraft, url: string | null, { apiKey, communityName, where }: { apiKey: string; communityName: string; where: CommunityPlace }): Promise<ReadNowAnswer> {
  const reads = pageReadsFor(category)
  if (!reads) return { state: 'none' }
  const website = websiteOf(category, draft)
  if (!url && !website) return { state: 'none' }
  // A page that turns the reader away is drawn in a browser, as the nightly
  // read does (Dec 17: Read now on Sons of Israel's page failed while the
  // watch could read it). The search draws in the same one (Dec 21).
  const { render, close } = pageRenderer()
  try {
    return await readPagesNow(category, draft, reads, url, website, render, { apiKey, communityName, where })
  } finally {
    await close()
  }
}

async function readPagesNow(
  category: CategoryConfig,
  draft: ReadNowDraft,
  reads: NonNullable<ReturnType<typeof pageReadsFor>>,
  url: string | null,
  website: string,
  render: Render | null,
  { apiKey, communityName, where }: { apiKey: string; communityName: string; where: CommunityPlace },
): Promise<ReadNowAnswer> {
  let urls = url ? [url] : []
  if (!url) {
    const search = await searchHoursPages(website, where.timezone, { render }, reads.kind)
    if (!search || 'error' in search) return { state: 'failed' }
    urls = search.found.slice(0, MAX_PAGES).map((p) => p.url)
    if (!urls.length) return { state: 'none' }
  }
  const contacts = contactFields(category, {})
  let details = { ...draft.details }
  let phone = draft.phone
  let opened = 0
  const pages: { url: string; hash?: string; readings?: Readings }[] = []
  const read = (u: string) => readListingPage(u, { timezone: where.timezone, pictures: reads.kind === 'times', render }).catch(() => null)
  for (const u of urls) {
    const source = await read(u)
    if (!source) continue
    opened++
    const listing = blank(category, { ...draft, phone, details })
    // What the reader makes of the page is kept as the nightly watch keeps
    // a page's readings. Until Dec 28 it was kept nowhere, so the watch's
    // first reading of the same words started from nothing and could
    // differ from the one the admin approved (readingMemo.ts: "the same
    // words, the same reading" began only at the watch's first read).
    // Asked once: an admin checks this reading before it stands.
    const memo = readingMemo({}, { once: true })
    const reading = await readPageFor(listing, category, reads, source, { apiKey, communityName, where, memo })
    const readings = memo.used()
    const got = reading.proposal?.submission as { phone?: unknown; details?: Record<string, unknown> } | undefined
    // What it gave is on the draft, so this reading is the page's
    // baseline: its fingerprint is kept, and its first night finds it
    // unchanged (hoursJobRun.ts, keepPagesRead). A page that gave nothing
    // has none, and is read on its first night as any page found is.
    pages.push({ url: u, ...(got?.details && Object.keys(got.details).length ? { hash: pageFingerprint(source, reads.kind, dayInTimezone(where.timezone, Date.now())), ...(Object.keys(readings).length ? { readings } : {}) } : {}) })
    if (got?.details) details = { ...details, ...got.details }
    if (typeof got?.phone === 'string') phone = got.phone
    if (source.contacts) {
      const { changes } = readPageContacts(contacts, blank(category, { ...draft, phone, details }), source.contacts)
      for (const [key, value] of Object.entries(changes)) {
        if (key === 'phone') phone ||= value
        else if (!details[key]) details[key] = value
      }
    }
  }
  if (!opened) return { state: 'failed' }
  const got = answer(draft, phone, details)
  return got.state === 'done' ? { ...got, pages: pages.map((p) => ({ ...p, job: reads.kind })) } : got
}

/** The latest email from that address, read for the shul's times. */
export async function readEmailNow(community: string, category: CategoryConfig, draft: ReadNowDraft, address: string, { apiKey, communityName, where }: { apiKey: string; communityName: string; where: CommunityPlace }): Promise<EmailNowAnswer> {
  const look = await latestEmailFrom(community, address)
  if (look.state !== 'found') return look
  const reads = pageReadsFor(category)
  const { email, on, account } = look
  const text = newsletterText(email.text)
  const file = attachmentSource(email.attachment)
  if (!reads || reads.kind !== 'times' || (text.length < 10 && !file)) return { state: 'no-times', on, account }
  const source = text.length >= 10 ? { url: '', text } : { url: '', text: null, ...file }
  const reading = await readPageFor(blank(category, draft), category, reads, source as never, { apiKey, communityName, where, now: email.date ? Date.parse(email.date) : undefined })
  const got = reading.proposal?.submission as { details?: Record<string, unknown> } | undefined
  const filled = answer(draft, draft.phone, { ...draft.details, ...got?.details })
  return filled.state === 'done' ? { state: 'found', on, account, details: filled.details } : { state: 'no-times', on, account }
}

/** An eruv's latest email, read for up or down. */
export async function readEruvEmailNow(community: string, address: string, timezone: string): Promise<EmailLook | { state: 'found'; on: string; account: string | null; status: string; words: string | null } | { state: 'no-times'; on: string; account: string | null }> {
  const look = await latestEmailFrom(community, address)
  if (look.state !== 'found') return look
  const reading = readEruvEmail(look.email, look.email.date ?? new Date().toISOString(), timezone)
  if (reading.kind !== 'read') return { state: 'no-times', on: look.on, account: look.account }
  return { state: 'found', on: look.on, account: look.account, status: reading.write.status, words: reading.write.words }
}

/** A place's own website, for its phone and email. */
export async function readSiteNow(category: CategoryConfig, draft: ReadNowDraft, timezone: string): Promise<ReadNowAnswer> {
  const website = websiteOf(category, draft)
  if (!website) return { state: 'none' }
  const { render, close } = pageRenderer()
  const source = await readListingPage(website, { timezone, render })
    .catch(() => null)
    .finally(close)
  if (!source) return { state: 'failed' }
  if (!source.contacts) return { state: 'none' }
  const { changes } = readPageContacts(contactFields(category, {}), blank(category, draft), source.contacts)
  const { phone, ...details } = changes
  return answer(draft, draft.phone || phone || '', { ...draft.details, ...details })
}

/** A food place's dishes, from its menu page or its website. */
export async function readMenuNow(category: CategoryConfig, draft: ReadNowDraft, url: string | null, apiKey: string): Promise<ReadNowAnswer> {
  const kind = dishKinds([category])[0]
  if (!kind) return { state: 'none' }
  const listing = blank(category, { ...draft, details: { ...draft.details, ...(url ? { [MENU_LINK_KEY]: url } : {}) } })
  const read = await readPlaceMenuPages(listing, kind, apiKey)
  if (read.status === 'failed' && !read.dishes.length) return { state: 'failed' }
  const had = selectValues(draft.details[kind.field.key])
  const names = read.dishes.map((d) => d.name).filter((n) => !had.includes(n))
  return answer(draft, draft.phone, { ...draft.details, [kind.field.key]: [...had, ...names] })
}

/** A hospital's contacts on Refuah: the page given, or the one where it is. */
export async function readRefuahNow(category: CategoryConfig, draft: ReadNowDraft, url: string | null): Promise<ReadNowAnswer> {
  let id = url ? refuahHospitalId(url) : null
  if (!id) {
    if (url || !draft.coords) return { state: 'not-found' }
    const near = await readRefuahNear([draft.coords])
    if ('error' in near) return { state: 'failed' }
    const match = matchRefuah([{ id: 'new', name: draft.name, geo: draft.coords }], near).get('new')
    if (match?.state !== 'matched') return { state: 'not-found' }
    id = match.refuah._id
  }
  const record = await readRefuahHospital(id)
  if ('error' in record) return { state: 'failed' }
  const one = sectionedBikurCholimOf(category)
  const fields = one ? [one] : category.detailFields.filter(isBikurCholimField)
  const found = refuahFields(record, new Set(fields.map((f) => f.key)), new Set(fields.filter((f) => f.entryFrom).map((f) => f.key)), one?.key)
  return answer(draft, draft.phone, { ...draft.details, ...found })
}

/** Whether a place is on the community's certifier lists, from the places
 *  each list's last read kept on its watch: nothing outside is asked, so
 *  this is at once. Any list's, by the comparison its nightly read makes
 *  (placeListWatch.ts); until Dec 30 Keystone-K's and Mekor Habracha's
 *  alone, by the parsers written for their pages. `null`: no list has
 *  been read. */
export function kosherLookup(
  category: CategoryConfig,
  draft: Pick<ReadNowDraft, 'name' | 'address' | 'phone' | 'details'>,
  lists: readonly KeptList[],
): { lists: { name: string; url: string; values: Record<string, unknown> }[]; none: string } | null {
  const read = lists.filter((l) => l.entries)
  if (!read.length) return null
  const place: ListListing = { id: 'new', category: category.id, status: 'approved', name: draft.name, address: draft.address, phone: draft.phone, details: draft.details }
  const delta = (details: Record<string, unknown> | undefined) =>
    Object.fromEntries(Object.entries(details ?? {}).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(draft.details[k])))
  const own = read.map((l) => l.who)
  const on: { name: string; url: string; values: Record<string, unknown> }[] = []
  for (const list of read) {
    const row = list.entries!.find((p) => sameListPlace(p, place))
    if (!row) continue
    // What the list would have it say: its certifier, and its Meat, Dairy
    // or Parve, where this place doesn't say them yet. A row the list
    // gives under another certifier, with a list of its own here, is that
    // list's to say.
    const add = listAdds(list.who, list.entries!, [place], [category], own.filter((w) => w !== list.who))[0]
    if (!add && !saysCertifier(draft.details, category, list.who)) continue
    // And its own page on the list, where the list has one for it, as the
    // place's certificate link.
    const link = row.link ? category.detailFields.find(isCertificateLink) : undefined
    on.push({ name: kosherListName(list.who), url: row.link ?? list.url, values: delta({ ...add?.details, ...(link ? { [link.key]: row.link } : {}) }) })
  }
  // "Keystone-K, IKC or KCL’s list".
  const whose = own.length > 1 ? `${own.slice(0, -1).join(', ')} or ${own.at(-1)}` : own[0]
  return { lists: on, none: `Not found on ${whose}’s list` }
}
