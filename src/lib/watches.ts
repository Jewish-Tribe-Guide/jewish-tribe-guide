// ─────────────────────────────────────────────────────────────────────────────
// Watches: the outside pages the guide reads on its own to stay current
// (freshness map, Oct 5), and the rules for whether each is still working.
//
// A watch that breaks quietly is the worst kind of stale: the queue looks
// calm and everyone assumes the guide is current. So every run records how
// it went, the admin is emailed once when a watch breaks and once when it
// recovers, and the Watches tab shows any watch that hasn't run lately.
//
// Pure: no database, no network. watchStore.ts keeps them; the cron
// (/api/cron/watches) runs them.
// ─────────────────────────────────────────────────────────────────────────────

import type { SenderEmail } from './newsletter'
import type { UnreadEmail } from './unreadEmail'
import type { PartGiven } from './timesParts'
import type { SourceRead } from './shulTimes'
import type { Readings } from './readingMemo'

export type WatchKind = 'keystone_list' | 'website'

export type Watch = {
  id: string
  communityId: string
  kind: WatchKind
  url: string
  resourceId: string | null
  label: string | null
  active: boolean
  createdAt: string
  createdBy: string | null
  lastRunAt: string | null
  lastOkAt: string | null
  lastError: string | null
  failingSince: string | null
  lastFiled: number | null
  pageHash: string | null
  pageChangedAt: string | null
  /** What its last full read found (migration 085): null until one is
   *  kept, and without the migration. */
  lastCheck: WatchCheck | null
}

/** What a full read of a watch found, kept until the next one, so the
 *  Watches tab can say what it read and whether that agrees with the
 *  listing, not only that the page opened (the user, Oct 20). Made by
 *  "Check now" and by a daily run that had the AI read a changed page, and
 *  by every run of a list read by code (Keystone-K, Mekor, Refuah).
 *
 *   result   agrees      read something, and the listing already says it
 *            differs     read something the listing doesn't say
 *            nothing     the page opened, but the AI found nothing to read
 *            unreadable  the page wouldn't open
 *   queue    what became of the differences: filed now, filed before (and
 *            not again), or waiting behind a suggestion already in the
 *            queue for that listing
 *   list     a list's counts: places on it, how many match the guide, how
 *            many differ, how many of those were filed this time */
export type WatchCheck = {
  /** A newsletter sender an admin answered about, then took off or
   *  undid: it never links itself to a place (newsletter.ts). */
  answered?: true
  at: string
  what: 'times' | 'hours' | 'dishes' | 'list' | 'contacts' | 'details'
  /** Where it read: the page, the page and its calendar, a PDF, the
   *  pictures of a menu on its page. */
  from: 'page' | 'calendar' | 'pdf' | 'pictures' | null
  /** `unsure`: it read something it couldn't set beside the listing
   *  (`unread`), so it can't say the two agree. */
  result: 'agrees' | 'differs' | 'unsure' | 'nothing' | 'unreadable'
  /** What it read, a short line each, the first few. */
  read: string[]
  /** How many more lines it read than `read` keeps. */
  more?: number
  differences: string[]
  /** What it read but couldn't compare: "Hours: opens 7:30 PM, closes
   *  9:30 PM, but which days isn’t said". */
  unread?: string[]
  queue: 'filed' | 'before' | 'waiting' | null
  /** Anything else worth a line: days left to the newsletter, say. */
  note?: string
  /** `notFound`, `notToGo`: rows of the list no draft was made for, by
   *  name: not found on Maps or the web, or taken for not somewhere to go
   *  (a maker, a hotel's events programme). Shown under the list in Places. */
  list?: { listed: number; matching: number; differences: number; filed: number; /** A list of places: its rows as last read, to tell which guide places are on it and which have left it (placeListWatch.ts). */ named?: { name: string; address?: string; phone?: string }[]; /** For none of the guide's pages. */ noPage?: string[]; /** Past where the guide reaches. */ tooFar?: string[]; notFound?: string[]; notToGo?: string[]; /** On a list of bare names: those no one has looked for on Google. */ notLooked?: string[]; /** Those the list says are no longer certified. */ lapsed?: string[]; /** Rows added as one place with another. */ together?: string[]; /** On the list, and nothing says what became of them: the site's own fault (listRules.ts, rule 1). */ lost?: string[] }
  /** A shul's page: the parts of its times it gave (timesParts.ts), for
   *  Shul times' Reads to name it by. */
  parts?: PartGiven[]
  /** A page read for hours (a mikvah's): the hours fields it gave, so its
   *  place's other pages leave those sections' notes to it
   *  (notesFromHoursPage, Dec 21). */
  hoursGiven?: string[]
  /** A Refuah watch's: the guide's entries it knows came from Refuah, by
   *  field and name (refuahWatch.ts), so only those are ever taken off. */
  refuahHad?: string[]
  /** A listing's page: its phone and email as the page gives them
   *  (contactRead.ts), by field key: the ones that match the listing, and
   *  the ones it would change. For the job page's Phone or Contact box. */
  contact?: { same: string[]; changes: string[] }
  /** A list's last read: the places it named (placeListWatch.ts's
   *  KeptListPlace), so a place's Kosher box and Add can say whether a
   *  place is on it without reading the list again (Oct 22 for the three
   *  lists then read by hand; Dec 30 for every list).
   *  Kept off the watch as the store hands it out: getListReads. */
  listRead?: ListRead
  /** A listing's page: the listing's own times or hours as they were when
   *  it read (listedAs in listingPageRun.ts). While the page and the
   *  listing both stay as they were, a page that agreed still agrees, and
   *  the daily run dates the listing again without the AI (Oct 23). */
  listedAs?: string
  /** A page a search found: how many of its reads running, each a fresh
   *  one, found nothing on it (stopsAfterNothing in hoursJob.ts). */
  nothingReads?: number
  /** A shul's page: the AI's readings of it, by the words it was given
   *  (readingMemo.ts), so the same words are read the same way next time.
   *  Kept off the watch as the store hands it out: getReadings. */
  readings?: Readings
  /** A kosher list's: the places on it Google said were permanently
   *  closed, and when, so they aren't asked about again every night
   *  (kosherListRun.ts's knownClosed, Nov 18). */
  closedOnGoogle?: { name: string; at: string }[]
  /** A shul's page: what it read, as sources (shulTimes.ts), for the
   *  shul's other pages to weigh beside theirs (shulPageRead.ts). */
  shulReads?: SourceRead[]
  /** A newsletter sender waiting to be told whose it is: its latest email,
   *  for its To do card (newsletter.ts, board N1). */
  email?: SenderEmail
  /** A linked newsletter's emails that came and aren't read yet
   *  (unreadEmail.ts). */
  unreadEmails?: UnreadEmail[]
}

export type ListRead = { updated: string | null; entries: unknown[] }

/** A check without its list's read or its readings: what's sent to a
 *  browser, each read on its own where it's needed. */
export function withoutListRead(c: WatchCheck): WatchCheck
export function withoutListRead(c: WatchCheck | null): WatchCheck | null
export function withoutListRead(c: WatchCheck | null): WatchCheck | null {
  if (!c?.listRead && !c?.readings) return c
  const rest = { ...c }
  delete rest.listRead
  delete rest.readings
  return rest
}

/** A check whose differences were filed, now or before, so they're a
 *  finding (watchFindings.ts): settled once none of the place's findings
 *  waits, since the admin updated the listing or skipped it. One that
 *  waited behind a suggestion already in the queue is settled too once a
 *  finding was decided after it (`decidedAt`), since that was the one it
 *  waited behind (Sons of Israel's home page, Oct 22: "In the queue" with
 *  nothing to open). And one with no queue at all: a page read again only
 *  to compare, after the listing moved, which never files (listingPageRun's
 *  `compareOnly`); its page said nothing new, so whatever it says was dealt
 *  with when it last changed (Ohel Leah's and Lower Merion's pages, Oct 27:
 *  each gave part of the notes the listing has whole). `waiting` unknown,
 *  nothing is settled. */
export const settles = (c: WatchCheck, waiting: number | undefined, decidedAt?: string | null) =>
  waiting === 0 && c.result === 'differs' && (c.queue === 'filed' || c.queue === 'before' || c.queue === null || (c.queue === 'waiting' && !!decidedAt && decidedAt >= c.at))

/** A check as a runner makes it; the run dates it. One carried over from
 *  an earlier read keeps that read's date: else it reads as this
 *  morning's, and one that waited behind a suggestion never settles
 *  (Mikvah Ohel Leah's, Oct 26). */
export type CheckFound = Omit<WatchCheck, 'at'> & { at?: string }

/** The `created_by` of the watches the daily run makes for each food
 *  place's menu (menuWatch.ts), so it only ever adds and removes its own,
 *  and the Watches tab says what they do. An admin's own watch on a menu
 *  page is an ordinary website watch. */
export const MENU_WATCH_CREATOR = 'menu links'

/** The `created_by` of the watches the daily run makes for each hospital
 *  it matches to Refuah by map position (refuahMatch.ts). As with menus,
 *  it only adds and removes its own. */
export const REFUAH_MATCH_CREATOR = 'Refuah match'

/** One place a list differs from the guide on, as a line for the Watches
 *  tab, saying why it wasn't filed this time when it wasn't. */
export function listDifference(name: string, what: string, filing: 'now' | 'before' | 'closed'): string {
  const why = filing === 'before' ? ' (filed before)' : filing === 'closed' ? ' (closed on Google, not filed)' : ''
  return `${name}: ${what}${why}`
}

/** What a run of a list read by code compared (Keystone-K's, Mekor's):
 *  how many places it lists, how many match the guide, how many differ,
 *  and how many of those it filed this time. The rest were filed before.
 *  Which places differ is kept too, so an admin can see them without
 *  pressing Check now (the user, Oct 20). */
export function listCheck(run: { entries: number; matching: number; findings: number; filed: number; differences?: string[] }): CheckFound {
  return {
    what: 'list',
    from: null,
    result: run.findings ? 'differs' : 'agrees',
    read: [],
    differences: run.differences ?? [],
    queue: run.findings ? (run.filed ? 'filed' : 'before') : null,
    list: { listed: run.entries, matching: run.matching, differences: run.findings, filed: run.filed },
  }
}

/** What one run of a watch came to. */
export type WatchOutcome =
  | {
      ok: true
      filed: number
      pageHash?: string
      check?: CheckFound
      /** It loaded, and needed the AI, but the run's reads were spent: not
       *  read, so not recorded as read (the user, Oct 26). Its last read and
       *  fingerprint stay, and it reads on a night with room. */
      skipped?: true
    }
  | { ok: false; error: string; check?: CheckFound }

/** A page address as the guide keeps it: https, no fragment, no trailing
 *  spaces. Null for anything that isn't a web page. */
export function normalizeWatchUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  // Another scheme ("mailto:", "tel:") isn't a page; "example.org:8080" is.
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!url.hostname.includes('.')) return null
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

/** The columns a run writes, and whether to email about it. */
export function afterRun(
  watch: Pick<Watch, 'failingSince' | 'pageHash' | 'pageChangedAt'>,
  outcome: WatchOutcome,
  now: string,
): {
  update: Partial<Pick<Watch, 'lastRunAt' | 'lastOkAt' | 'lastError' | 'failingSince' | 'lastFiled' | 'pageHash' | 'pageChangedAt' | 'lastCheck'>>
  alert: 'broke' | 'recovered' | null
} {
  // A run that only fingerprinted the page keeps the last check's result.
  const check = outcome.check ? { lastCheck: { ...outcome.check, at: outcome.check.at ?? now } } : {}
  if (!outcome.ok) {
    return {
      update: { lastRunAt: now, lastError: outcome.error, failingSince: watch.failingSince ?? now, ...check },
      alert: watch.failingSince ? null : 'broke',
    }
  }
  // Skipped: it loaded, so it isn't failing, but it wasn't read. Neither
  // run date moves, so the tab says Not reached, not Read (nightKinds.ts),
  // and the next night's run takes it before those it read.
  if (outcome.skipped) {
    return { update: { ...(watch.failingSince ? { lastError: null, failingSince: null } : {}), ...check }, alert: watch.failingSince ? 'recovered' : null }
  }
  const update: ReturnType<typeof afterRun>['update'] = {
    lastRunAt: now,
    lastOkAt: now,
    lastError: null,
    failingSince: null,
    lastFiled: outcome.filed,
    ...check,
  }
  if (outcome.pageHash !== undefined) {
    update.pageHash = outcome.pageHash
    // The first read sets the baseline: nothing has changed yet.
    if (watch.pageHash && watch.pageHash !== outcome.pageHash) update.pageChangedAt = now
  }
  return { update, alert: watch.failingSince ? 'recovered' : null }
}

/** Two days without a run means the daily cron itself has stopped. */
export const STALE_AFTER_MS = 2 * 86_400_000

export type WatchHealth =
  | { state: 'paused' }
  | { state: 'waiting' } // added, not run yet
  | { state: 'working'; since: string }
  | { state: 'failing'; since: string; error: string }
  | { state: 'stale'; lastRunAt: string }

export function watchHealth(watch: Pick<Watch, 'active' | 'lastRunAt' | 'lastOkAt' | 'lastError' | 'failingSince'>, now: number): WatchHealth {
  if (!watch.active) return { state: 'paused' }
  if (!watch.lastRunAt) return { state: 'waiting' }
  if (now - Date.parse(watch.lastRunAt) > STALE_AFTER_MS) return { state: 'stale', lastRunAt: watch.lastRunAt }
  if (watch.failingSince) return { state: 'failing', since: watch.failingSince, error: watch.lastError ?? 'Unknown error' }
  return { state: 'working', since: watch.lastOkAt ?? watch.lastRunAt }
}
