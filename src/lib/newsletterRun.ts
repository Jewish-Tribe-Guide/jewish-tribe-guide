// One shul newsletter, received: read for what it changes, and filed as
// suggestions for an admin (newsletter.ts has the rules). Writes no
// listing. Called by /api/inbound/email for each email the community's own
// address receives, and by a place's Read now. Server-only.

import { createHash } from 'node:crypto'
import { getAdminClient } from '@/lib/supabase/admin'
import { submitListingCreate, submitListingUpdate } from '@/lib/submissionStore'
import { eventsContextFor } from '@/lib/eventsRun'
import { eventFilings } from '@/lib/messageEvents'
import { sendSubmissionNotification } from '@/lib/email'
import { reportServerError } from '@/lib/serverError'
import { listCategories } from '@/lib/categoryStore'
import { listApprovedResources } from '@/lib/resourceStore'
import { readShulText, type CommunityPlace } from '@/lib/shulWeekReading'
import { heldWeeks, newsletterWeeks, withFindings } from '@/lib/shulWeekFiling'
import { weekFrom } from '@/lib/shulTimes'
import { currentSeason } from '@/lib/season'
import { buildCatalog, itemsChange, readMessage } from '@/lib/messageReader'
import { fieldsEdit, readFieldChanges } from '@/lib/fieldChanges'
import { editSubmission } from '@/lib/editSubmission'
import { readSchedules, regularMinyanim, schedulesKey } from '@/lib/schedules'
import { seasonOf } from '@/lib/scheduleUpdate'
import { partLines, splitParts, weekChangesTimes, type PartSource } from '@/lib/timesParts'
import type { ScheduleSource } from '@/lib/scheduleReader'
import type { SubmissionSource } from '@/lib/submissionSource'
import { jobsOff } from '@/lib/jobOff'
import { listsOf } from '@/lib/inboundEmail'
import { sentFrom } from '@/lib/emailAuth'
import { addWatch, getWatchByUrl, listWatches, removeWatch, updateWatch } from '@/lib/watchStore'
import { isEruv } from '@/lib/eruv'
import { listEruvimForAdmin, updateEruv } from '@/lib/eruvStore'
import { receiveEruvEmail, type EruvEmailResult } from '@/lib/eruvEmailRun'
import { afterRun, type Watch, type WatchCheck } from '@/lib/watches'
import type { ResourceSubmission, SubmissionRow } from '@/types'
import { changedUnread, doneReading, EMAIL_READ_LIMIT_MS, startedReading, type UnreadEmail } from '@/lib/unreadEmail'
import {
  isEventsOnlyNewsletter,
  isIgnoredSender,
  isNewsletterWatch,
  isWaitingSender,
  NEWSLETTER_WATCH_CREATOR,
  NEWSLETTER_WATCH_NAME,
  newsletterText,
  newsletterUrl,
  nextSenderEmail,
  ownSitePlace,
  readsEvents,
  senderAddress,
  senderName,
  type SenderEmail,
} from '@/lib/newsletter'

export type NewsletterEmail = {
  /** Gmail's id for the message: the same email sent twice is read once. */
  messageId: string
  /** The receiving service's id for it (Resend's email_id), so a sender's
   *  To do card can open it (board N1). */
  receivedId?: string | null
  from: string
  /** The mailing list it came through (its List-Post address, lower case),
   *  if any: a list sends each email from whoever posted it. */
  list?: string | null
  /** Who it was sent to (To and Cc, lower case): a list's post is
   *  addressed to the list, so this finds the list when its headers don't
   *  (Dec 2: JCOR's Chanukah post reached the admins). */
  recipients?: readonly string[]
  subject: string
  /** When it was sent, ISO. */
  date: string | null
  text: string
  /** Its first PDF or picture, if any: shuls often send the times as one. */
  attachment: { mime: string; b64: string } | null
  /** Gmail's Authentication-Results header for it: who Gmail found really
   *  sent it (emailAuth.ts). Missing from a script copied before Nov 20. */
  auth?: string | null
  /** Whose Authentication-Results `auth` is to be believed from: Gmail's
   *  when unset (the script), the site's own mail service's for an email
   *  it took in (inboundEmail.ts). */
  authServers?: readonly string[]
}

/** What became of it, for the script: `unknown`, `unlinked` and a failure
 *  are sent again next time; anything else is done with. */
export type NewsletterResult =
  | { status: 'not_newsletter' }
  | { status: 'unknown' }
  | { status: 'unlinked'; watchId: string | null }
  | { status: 'waiting'; watchId: string }
  | { status: 'paused' }
  | { status: 'ignored' }
  | { status: 'already' }
  | { status: 'read'; filed: number }
  /** A new sender that linked itself to a place with a Status field: its
   *  emails are that status from now on (eruvEmailRun.ts). */
  | EruvEmailResult

const BUCKET = 'site-assets'
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

export function emailHash(messageId: string): string {
  return createHash('sha256').update(messageId).digest('hex')
}

export function attachmentSource(a: NewsletterEmail['attachment']): ScheduleSource | null {
  if (!a) return null
  if (a.mime === 'application/pdf') return { pdf: a.b64 }
  if (IMAGE_TYPES.has(a.mime)) return { image: a.b64, mime: a.mime }
  return null
}

/** Kept, so the admin can check the times against it. */
async function keepAttachment(a: NonNullable<NewsletterEmail['attachment']>): Promise<string | null> {
  const ext = a.mime === 'application/pdf' ? 'pdf' : a.mime.split('/')[1]
  const path = `newsletter-source/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
  const storage = getAdminClient().storage.from(BUCKET)
  const { error } = await storage.upload(path, Buffer.from(a.b64, 'base64'), {
    contentType: a.mime,
    upsert: false,
  })
  if (error) {
    console.error('[newsletter] could not keep the attachment:', error.message)
    return null
  }
  return storage.getPublicUrl(path).data.publicUrl
}

/**
 * Receives one email. One from a sender the guide doesn't have is left
 * alone here: no watch is added for it. A linked one is read, and the watch records it: the last email's
 * time (pageChangedAt), what it filed, and the email itself (pageHash), so
 * the same one sent again files nothing.
 *
 * A reader that fails (the AI down) throws, with nothing filed, and the
 * watch records the failure. The email is kept on the watch as not read
 * from before its read starts (unreadEmail.ts), so one cut off partway,
 * with nobody left to record it, is known too and read again.
 *
 * `tellAdmins` emails the admins each suggestion as it's filed, as a
 * person's suggestion is (Dec 3): a newsletter arrives on its own, so it
 * doesn't wait for the morning email, which is for what the scheduled
 * checks find. The inbound route sets it; an admin's own Read now doesn't,
 * since they're looking at it.
 */
export async function receiveNewsletter(
  community: string,
  email: NewsletterEmail,
  { apiKey, communityName, where, now = new Date().toISOString(), tellAdmins = false }: { apiKey: string; communityName: string; where: CommunityPlace; now?: string; tellAdmins?: boolean },
): Promise<NewsletterResult> {
  const address = senderAddress(email.from)
  if (!address) return { status: 'not_newsletter' }
  // A list's email is from whoever posted it: the list's address is the
  // one a watch can have.
  let watch = await getWatchByUrl(community, newsletterUrl(address))
  for (const list of watch ? [] : listsOf(email)) if ((watch = await getWatchByUrl(community, newsletterUrl(list)))) break
  if (!watch) return { status: 'unknown' }
  if (isIgnoredSender(watch)) return { status: 'ignored' }
  if (!isNewsletterWatch(watch)) return { status: 'not_newsletter' }
  const eventsOnly = isEventsOnlyNewsletter(watch)
  if (!watch.resourceId && !eventsOnly) {
    // At its place's own website: linked, and read as that place's.
    const linked = await linkItself(community, watch, email)
    if (!linked) {
      // Waiting for an admin to say whose it is: its To do card shows this
      // one (board N1).
      await updateWatch(community, watch.id, { lastCheck: senderCheck(nextSenderEmail(watch.lastCheck?.email, email, now), watch.lastCheck?.answered), pageChangedAt: email.date ?? now })
      return { status: 'unlinked', watchId: watch.id }
    }
    if ('status' in linked) return readStatus(community, linked.status, email, where.timezone, now)
    watch = linked.watch
  }
  if (!watch.active) return { status: 'paused' }
  // Minyan times turned off here (jobOff.ts): its emails are taken in and
  // read for nothing, as the nightly run reads nothing. One read for events
  // alone goes by the Events job's switch instead.
  if (jobsOff((await listWatches(community)).watches).includes(eventsOnly ? 'events' : 'newsletters')) return { status: 'paused' }
  const hash = emailHash(email.messageId)
  if (watch.pageHash === hash) return { status: 'already' }

  await saveUnread(community, watch, (list) => startedReading(list, email, now))
  const progress: Progress = { step: 'opening the guide’s listings', stopped: false, filed: 0, filing: () => saveUnread(community, watch, (list) => changedUnread(list, email.messageId, { filing: true })) }
  try {
    const rows = await withinLimit(progress, readAndFile(community, watch, email, { apiKey, communityName, where }, progress))
    const filed = rows.length
    const { update } = afterRun(watch, { ok: true, filed }, now)
    // An older email, read again after a newer one was, leaves the newer as
    // the last that came.
    const older = !!email.date && !!watch.pageChangedAt && Date.parse(email.date) < Date.parse(watch.pageChangedAt)
    await saveUnread(community, watch, (list) => doneReading(list, email), {
      ...update,
      ...(older ? {} : { pageHash: hash, pageChangedAt: email.date ?? now }),
    })
    if (tellAdmins) for (const row of rows) await sendSubmissionNotification(row).catch((err) => reportServerError('[newsletter] admin notification failed:', err))
    return { status: 'read', filed }
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err)
    const { update } = afterRun(watch, { ok: false, error: `Couldn’t read “${email.subject.slice(0, 80)}”: ${why}` }, now)
    // Nothing filed and the read over: it can be read again from the start.
    const again = !progress.filed && !progress.stopped ? { filing: undefined } : {}
    await saveUnread(community, watch, (list) => changedUnread(list, email.messageId, { error: why, ...again }), update).catch((e) => reportServerError('[newsletter] couldn’t record a failed read:', e))
    throw err
  }
}

/** Where a read is, for saying what stopped it. */
type Progress = {
  step: string
  /** Out of time: it must file nothing from here on. */
  stopped: boolean
  filed: number
  /** Called just before the first suggestion is filed. */
  filing: () => Promise<void>
}

/** The read, or an error naming the step it was on when its time ran out. */
async function withinLimit<T>(progress: Progress, read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      progress.stopped = true
      reject(new Error(`Took too long ${progress.step}`))
    }, EMAIL_READ_LIMIT_MS)
  })
  try {
    return await Promise.race([read, late])
  } finally {
    clearTimeout(timer)
  }
}

/** Changes the watch's unread emails, with `patch`, from the watch as it is
 *  now: another of its emails may have come since this one's read began. */
export async function saveUnread(community: string, watch: Watch, change: (list: UnreadEmail[] | undefined) => UnreadEmail[], patch: Partial<Watch> = {}): Promise<void> {
  const before = ((await getWatchByUrl(community, watch.url)) ?? watch).lastCheck
  const unread = change(before?.unreadEmails)
  const rest: WatchCheck = { ...(before ?? { at: new Date().toISOString(), what: 'times', from: null, result: 'nothing', read: [], differences: [], queue: null }) }
  delete rest.unreadEmails
  const lastCheck = unread.length ? { ...rest, unreadEmails: unread } : before && (rest.email || rest.answered) ? rest : null
  await updateWatch(community, watch.id, { ...patch, lastCheck })
}

/** What a waiting sender's watch keeps: its latest email, for the card. */
function senderCheck(email: SenderEmail, answered?: true): WatchCheck {
  return { at: email.at, what: 'times', from: null, result: 'nothing', read: [], differences: [], queue: null, email, ...(answered ? { answered } : {}) }
}

/**
 * A waiting sender links itself to its place (the user, Dec 24) when its
 * address is at exactly one place's own website (`ownSitePlace`) and the
 * receiving server found that domain really sent the email (emailAuth.ts:
 * a From line is only words). Linked as an admin's Link does it, so what
 * the email says still waits in To do. Never a sender an admin answered
 * about before (`answered`). Null leaves it waiting, with To do's guess.
 *
 * A place with a Status-type field takes its sender as where its status
 * comes from, as "Link it" on its listing does (the user, Dec 24: "eruv
 * should do it like any other category"): `status` is that place. Only
 * one that nothing gives a status yet, by page or email.
 */
async function linkItself(community: string, watch: Watch, email: NewsletterEmail): Promise<{ watch: Watch } | { status: string } | null> {
  if (!isWaitingSender(watch) || watch.lastCheck?.answered) return null
  const address = watch.url.replace(/^mailto:/, '')
  if (sentFrom(email.auth, address, email.authServers) !== true) return null
  const [listings, categories] = await Promise.all([listApprovedResources(community, { withHidden: true }), listCategories(community)])
  const shown = new Map(categories.filter((c) => c.active !== false).map((c) => [c.id, c]))
  const place = ownSitePlace(
    address,
    listings.filter((l) => shown.has(l.category)).map((l) => ({ id: l.id, category: l.category, website: typeof l.website === 'string' ? l.website : null })),
  )
  if (!place) return null
  if (shown.get(place.category)!.detailFields.some((f) => f.type === 'eruvStatus')) {
    // The Status watch matches an email by its From or its list, no other way.
    if (address !== senderAddress(email.from) && address !== email.list) return null
    const eruv = (await listEruvimForAdmin(community)).eruvim.find((e) => isEruv(e, place.id))
    if (!eruv || eruv.statusUrl || eruv.statusEmail) return null
    await updateEruv(community, eruv.id, { statusEmail: address }, eruv)
    await removeWatch(community, watch.id)
    return { status: eruv.id }
  }
  const patch = { resourceId: place.id, active: true }
  await updateWatch(community, watch.id, patch)
  return { watch: { ...watch, ...patch } }
}

/** The email of a sender that just became a place's status, read for it. */
async function readStatus(community: string, id: string, email: NewsletterEmail, timezone: string, now: string): Promise<NewsletterResult> {
  return (await receiveEruvEmail(community, email, { timezone, now })) ?? { status: 'eruv', eruv: id, read: 'no_status' }
}

/**
 * A newsletter from a sender the guide has never had (board N1, Dec 7):
 * kept as a sender waiting for an admin to say whose it is, with this
 * email, so To do shows it once per sender. Keyed by the list it came
 * through, when it says, since a list sends each post from whoever wrote
 * it. Nothing is read until then, unless its address is at one place's
 * own website: then it links itself (`linkItself`).
 */
export async function keepNewSender(
  community: string,
  email: NewsletterEmail,
  now = new Date().toISOString(),
  read?: { apiKey: string; communityName: string; where: CommunityPlace; tellAdmins?: boolean },
): Promise<NewsletterResult> {
  const address = email.list ?? senderAddress(email.from)
  if (!address) return { status: 'not_newsletter' }
  const url = newsletterUrl(address)
  const check = senderCheck(nextSenderEmail(null, email, now))
  const added = await addWatch(community, { kind: 'website', url, resourceId: null, label: senderName(email.from) ?? address, createdBy: NEWSLETTER_WATCH_CREATOR, active: false })
  // Two at once (Resend sends a list's post to each address it has): the
  // other made it, so this one is counted on it.
  const watch = added ?? (await getWatchByUrl(community, url))
  if (!watch) return { status: 'not_newsletter' }
  await updateWatch(community, watch.id, {
    lastCheck: added ? check : senderCheck(nextSenderEmail(watch.lastCheck?.email, email, now), watch.lastCheck?.answered),
    pageChangedAt: email.date ?? now,
  })
  // At its place's own website: linked, and this email read for the place
  // (`read`, from the inbound route). Else it waits for an admin.
  const linked = read ? await linkItself(community, watch, email) : null
  if (linked && 'status' in linked) return readStatus(community, linked.status, email, read!.where.timezone, now)
  if (linked) return receiveNewsletter(community, email, { ...read!, now })
  return { status: 'waiting', watchId: watch.id }
}

/** Reads the email for its shul, files what it changes, and returns the
 *  suggestions it filed. */
async function readAndFile(
  community: string,
  watch: Watch,
  email: NewsletterEmail,
  { apiKey, communityName, where }: { apiKey: string; communityName: string; where: CommunityPlace },
  progress: Progress,
): Promise<SubmissionRow[]> {
  const [listings, categories] = await Promise.all([listApprovedResources(community, { withHidden: true }), listCategories(community)])
  const live = categories.filter((c) => c.active !== false)
  const byId = new Map(listings.map((l) => [l.id, l]))
  const catById = new Map(live.map((c) => [c.id, c]))
  // One read for events alone has no place (board N2b): only its events
  // are filed, put on by whoever it names.
  const eventsOnly = isEventsOnlyNewsletter(watch)
  const shul = eventsOnly ? undefined : byId.get(watch.resourceId ?? '')
  const shulCategory = shul && catById.get(shul.category)
  if (!eventsOnly && (!shul || !shulCategory)) throw new Error('The shul this newsletter is linked to isn’t in the guide any more')

  const text = newsletterText(email.text)
  // Read from the day it was sent: the first run reads two weeks back.
  const sentAt = email.date ? Date.parse(email.date) : undefined
  const fileSource = attachmentSource(email.attachment)
  const key = shul && shulCategory?.detailFields.find((f) => f.type === 'minyanim')?.key
  // All at once: three model calls one after another wouldn't fit the
  // minute a request has.
  // A minyan it says is at another shul the guide already has (Mekor's
  // "Mincha at … Mikveh Israel") is that shul's, not this one's.
  const guide = async () => listings
  progress.step = 'reading its words'
  const [fromText, fromFile, others] = await Promise.all([
    shul && key && text.length >= 10 ? readShulText(shul, key, { text }, apiKey, { where, sentAt, others: guide }) : null,
    shul && key && fileSource ? readShulText(shul, key, fileSource, apiKey, { where, sentAt, others: guide }) : null,
    text.length >= 10 && (shul || readsEvents(watch))
      ? readMessage({ text, images: [] }, buildCatalog(listings, live), {
          apiKey,
          communityName,
          ...(shul ? { about: shul.id } : {}),
          events: readsEvents(watch),
        })
      : null,
  ])

  progress.step = 'working out what it changes'

  const from = `${shul?.name ?? (watch.label || senderAddress(email.from) || 'This sender')}’s newsletter`
  const when = email.date ? ` (${new Date(email.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })})` : ''
  const heading = `From ${from}: “${email.subject.slice(0, 200)}”${when}.`
  const sourceFor = (listingId: string, photoUrl?: string | null): SubmissionSource => ({
    readBy: 'ai',
    from,
    ...(text ? { original: text } : {}),
    ...(photoUrl ? { photoUrl } : {}),
    note: email.subject.slice(0, 200),
    // The shul is the authority on itself, not on a store it mentions.
    ...(shul && listingId === shul.id ? { named: shul.name } : {}),
  })
  const filings: {
    listingId: string
    name: string
    submission: ResourceSubmission
    lines: string[]
    photoUrl?: string | null
    /** Which of the shul's times it changes (timesParts.ts). */
    part?: PartSource
  }[] = []

  // The shul's times: from the email's words, or from its PDF or picture
  // when the words had none. A newsletter with no times at all (most of
  // them: classes, simchas, a kiddush) files nothing.
  const gave = (r: typeof fromText) => !!r && (r.reading.times.length > 0 || (r.reading.cancelled?.length ?? 0) > 0)
  const got = gave(fromText) ? { r: fromText!, file: false } : gave(fromFile) ? { r: fromFile!, file: true } : null
  if (shul && shulCategory && key && got) {
    const sk = schedulesKey(key)
    const { reading, week, today, zmanim, elsewhere } = got.r
    // By the rule (shulTimes.ts), as the website's weeks are: each part it
    // gives whole is that part's week, and a day it leaves out has no
    // minyan; one it gives a time or two of is set against the usual
    // times. It never changes the usual times: a newsletter is about its
    // week (item 82, step 4).
    const minyanim = regularMinyanim(shul[key])
    const season = currentSeason(Date.now(), where.timezone)
    const usual = minyanim.filter((m) => !seasonOf(m) || !season || seasonOf(m) === season)
    const source = { id: `newsletter:${email.messageId}`, kind: 'newsletter' as const, label: from, at: email.date ?? new Date().toISOString() }
    let schedules = readSchedules(shul[sk])
    const weekLines: Record<string, string[]> = {}
    for (const w of newsletterWeeks(reading, source, week)) {
      const ctx = { week: w.week, today, usual, held: heldWeeks(schedules, w.week), zmanim }
      const put = withFindings(schedules, weekFrom([w.read], ctx), ctx, { now: Date.now(), by: 'newsletter' })
      schedules = put.schedules
      Object.assign(weekLines, put.lines)
    }
    const whole = editSubmission(shulCategory, shul, { [key]: minyanim, [sk]: schedules })
    const listed = { ...whole.details, [key]: shul[key] ?? null, [sk]: shul[sk] ?? null }
    // A week that differs only in a note or on a day gone by isn't filed.
    const parts = Object.keys(weekLines).length ? splitParts(listed, whole.details ?? {}, key).filter((p) => weekChangesTimes(p.source, listed, p.details, today)) : []
    const photoUrl = parts.length && got.file && email.attachment ? await keepAttachment(email.attachment) : null
    for (const p of parts)
      filings.push({
        listingId: shul.id,
        name: shul.name,
        submission: { ...whole, details: p.details },
        lines: [...partLines(p.source, listed, p.details), ...(p.source.schedules ?? []).flatMap((id) => weekLines[id] ?? []), ...(p === parts[0] ? elsewhere : [])],
        photoUrl,
        part: p.source,
      })
  }

  // Anything else it says about a place in the guide. Only what the reader
  // could place without asking: there's no one here to answer.
  for (const p of shul ? (others?.proposals ?? []) : []) {
    if ((p.kind !== 'items' && p.kind !== 'fields') || !p.listingId || p.ask) continue
    const listing = byId.get(p.listingId)
    const category = listing && catById.get(listing.category)
    if (!listing || !category) continue
    if (p.kind === 'items') {
      const change = itemsChange(category, listing, p.items)
      if (change && change.lines.length)
        filings.push({
          listingId: listing.id,
          name: listing.name,
          submission: change.submission,
          lines: change.lines,
        })
    } else {
      const { submission, lines } = fieldsEdit(category, listing, readFieldChanges(category, listing, p.changes).values)
      if (lines.length)
        filings.push({
          listingId: listing.id,
          name: listing.name,
          submission,
          lines,
        })
    }
  }

  // A one-time event it announces: a new listing on the events page, put
  // on by the shul unless it names another place (messageEvents.ts).
  // Not when the Events watch was told to leave this one's out (board N6d).
  const events = readsEvents(watch) ? (others?.proposals.flatMap((p) => (p.kind === 'new_event' ? [{ ...p.event, hostId: p.listingId }] : [])) ?? []) : []
  const eventsCtx = events.length ? await eventsContextFor({ slug: community, timezone: where.timezone }, live, listings, { sentAt: email.date, hostId: shul?.id ?? null, source: watch.url }) : null
  const creates = eventsCtx ? eventFilings(events, eventsCtx).flatMap((f) => ('filed' in f ? [f.filed] : [])) : []

  const rows: SubmissionRow[] = []
  // Out of time already, and said so: it will be read again.
  if (progress.stopped) throw new Error('Out of time')
  if (creates.length || filings.length) {
    progress.step = 'filing what it found'
    await progress.filing()
  }
  for (const c of creates) {
    rows.push(await submitListingCreate(
      community,
      Object.assign({}, c.submission, { source: sourceFor(''), submittedBy: { name: NEWSLETTER_WATCH_NAME } }),
      [heading, 'A new event.', c.note].join('\n\n'),
    ))
    progress.filed++
  }
  for (const f of filings) {
    rows.push(await submitListingUpdate(
      community,
      f.listingId,
      Object.assign({}, f.submission, {
        source: { ...sourceFor(f.listingId, f.photoUrl), ...(f.part ? { part: f.part } : {}) },
      }),
      [heading, f.lines.join('\n')].join('\n\n'),
      { name: NEWSLETTER_WATCH_NAME },
    ))
    progress.filed++
  }
  return rows
}
