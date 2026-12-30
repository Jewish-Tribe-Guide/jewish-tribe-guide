import { KEYSTONE_LIST_URL } from './keystoneWatch'
import { runKeystoneWatch } from './keystoneRun'
import { isMekorList } from './mekorWatch'
import { runMekorWatch } from './mekorRun'
import { isKclList } from './kclWatch'
import { runKclWatch } from './kclRun'
import { readWebsite } from './websiteWatch'
import { refuahHospitalId } from './refuahWatch'
import { runRefuahWatch } from './refuahRun'
import { menuOnPage, runMenuWatch, type MenuReadBudget } from './menuWatchRun'
import { mergeSharedPage, splitPageHash } from './sharedPageWatch'
import { isListingPageWatch } from './listingPageWatch'
import { runListingPageWatch } from './listingPageRun'
import { updateWatch } from './watchStore'
import { stopsAfterNothing } from './hoursJob'
import { afterRun, listCheck, MENU_WATCH_CREATOR, withoutListRead, type Watch, type WatchOutcome } from './watches'
import { isNewsletterWatch, quietError } from './newsletter'
import { receivingSwitchedOff } from './receivedEmail'
import { isEruvWebsiteWatch } from './eruvWebsite'
import { runEruvWebsiteWatch } from './eruvWebsiteRun'
import { isEventsSourceWatch } from './eventsSource'
import { runEventsSource } from './eventsRun'
import { isPlaceListWatch } from './placeListWatch'
import { runPlaceListWatch } from './placeListRun'

// Runs a watch and records how it went (watches.ts has the rules). Shared by
// the daily cron and the admin tab's "Check now". Server-only.

/** Philadelphia's Keystone-K watch ran from code alone before migration 070
 *  gave watches a table. Until that migration is run, the cron still runs
 *  it, with nothing recorded. */
export const BUILT_IN_WATCHES: Pick<Watch, 'communityId' | 'kind' | 'url'>[] = [
  { communityId: 'philly', kind: 'keystone_list', url: KEYSTONE_LIST_URL },
]

/** What Google said was closed, kept on the check for the next run. */
const closedOf = (run: { closedSeen?: { name: string; at: string }[] }) => (run.closedSeen?.length ? { closedOnGoogle: run.closedSeen } : {})

/** Said on every newsletter while Resend's webhook is off: none of them
 *  is being read, whatever each last sent. */
export const RECEIVING_OFF = 'The guide isn’t being handed its email: the webhook at Resend is switched off'

/** Asked once a run, not once a newsletter. */
let offAsked: { at: number; off: Promise<boolean | null> } | null = null
const switchedOffThisRun = () => {
  if (!offAsked || Date.now() - offAsked.at > 5 * 60_000) offAsked = { at: Date.now(), off: receivingSwitchedOff() }
  return offAsked.off
}

/** What a newsletter's nightly check asks of the mail service: one
 *  question, and never a read. Dec 28 to 29 the check also read each
 *  sender's latest email when the guide hadn't; a newsletter's read takes
 *  minutes, the five of them held the run to its limit two runs in two,
 *  and no read finished. A missed email wants a job of its own. */
export const newsletters = { switchedOff: switchedOffThisRun }

export async function runWatch(
  watch: Pick<Watch, 'communityId' | 'kind' | 'url'> & Partial<Pick<Watch, 'label' | 'resourceId' | 'createdBy' | 'pageHash' | 'pageChangedAt' | 'createdAt' | 'lastFiled' | 'lastCheck'>>,
  budget?: MenuReadBudget,
  now = Date.now(),
  { full = false }: { full?: boolean } = {},
): Promise<WatchOutcome> {
  try {
    // A shul's newsletter comes to the guide (newsletter.ts): nothing to
    // fetch, only whether it has gone quiet. What the last one filed stays.
    if (isNewsletterWatch({ createdBy: watch.createdBy ?? null, url: watch.url })) {
      // Unless Resend has stopped handing it over (Dec 28).
      if (await newsletters.switchedOff()) return { ok: false, error: RECEIVING_OFF }
      const error = quietError(watch.pageChangedAt ?? null, watch.createdAt ?? new Date(now).toISOString(), now)
      return error ? { ok: false, error } : { ok: true, filed: watch.lastFiled ?? 0 }
    }
    // A list on the general list reader, however it got there: one an
    // admin gave in Add's box, or one moved off the reader written for
    // it. Asked first: Mekor's and KCL's readers are chosen by the list's
    // address, which doesn't change when a list is moved (Dec 25).
    if (isPlaceListWatch({ createdBy: watch.createdBy ?? null })) return await runPlaceListWatch({ communityId: watch.communityId, url: watch.url, label: watch.label ?? null, pageHash: watch.pageHash ?? null }, budget, { full })
    if (watch.kind === 'keystone_list') {
      const run = await runKeystoneWatch(watch.communityId, watch.url, { closedBefore: watch.lastCheck?.closedOnGoogle, now })
      return run.ok ? { ok: true, filed: run.filed, check: { ...listCheck(run), listRead: run.listRead, ...closedOf(run) } } : { ok: false, error: run.error }
    }
    // Mekor Habracha's kosher list, read place by place like Keystone-K's
    // (mekorWatch.ts). A website watch: no migration gave it a kind.
    if (isMekorList(watch.url)) {
      const run = await runMekorWatch(watch.communityId, watch.url, { closedBefore: watch.lastCheck?.closedOnGoogle, now })
      return run.ok ? { ok: true, filed: run.filed, check: { ...listCheck(run), listRead: run.listRead, ...closedOf(run) } } : { ok: false, error: run.error }
    }
    // KCL's list of names, linked from its home page: it dates the
    // hechsher of the places that say KCL and are on it, and files a card
    // for each that says KCL and isn't (kclWatch.ts).
    if (isKclList(watch.url)) {
      const run = await runKclWatch(watch.communityId, watch.url)
      return run.ok ? { ok: true, filed: run.filed, check: { ...listCheck(run), listRead: run.listRead } } : { ok: false, error: run.error }
    }
    // A hospital's page on Refuah builds itself in the browser, so it's read
    // from the data it's built from, and compared with the hospital's
    // listing (refuahWatch.ts).
    if (refuahHospitalId(watch.url)) return await runRefuahWatch(watch.communityId, watch.url, watch.resourceId ?? null, watch.lastCheck)
    // An eruv's website, for its hotline and email alerts (eruvWebsite.ts).
    if (isEruvWebsiteWatch({ createdBy: watch.createdBy ?? null })) return await runEruvWebsiteWatch(watch.communityId, watch.url)
    // An events source: its calendar or events page, read by code, or a
    // page of words read by the AI when they changed (eventsPageReader.ts);
    // each new event filed to To do (eventsWatch.ts).
    if (isEventsSourceWatch({ createdBy: watch.createdBy ?? null })) return await runEventsSource(watch.communityId, { url: watch.url, label: watch.label ?? watch.url }, { pageHash: watch.pageHash ?? null, budget, full })
    // A food place's menu, read by the AI only when it changed (menuWatch.ts).
    if (watch.createdBy === MENU_WATCH_CREATOR) {
      return await runMenuWatch({ communityId: watch.communityId, url: watch.url, resourceId: watch.resourceId ?? null, pageHash: watch.pageHash ?? null }, budget, { full })
    }
    // A shul's or mikvah's own page, read by the AI for its times or hours
    // only when it changed (listingPageWatch.ts). Shares the run's AI reads.
    // A page that is also its place's menu link has its menu read too, each
    // read with its own fingerprint (sharedPageWatch.ts).
    if (isListingPageWatch({ createdBy: watch.createdBy ?? null })) {
      const hashes = splitPageHash(watch.pageHash)
      const page = await runListingPageWatch({ communityId: watch.communityId, url: watch.url, resourceId: watch.resourceId ?? null, pageHash: hashes.page, createdBy: watch.createdBy ?? null, lastCheck: watch.lastCheck ?? null }, budget, { full })
      const menuOf = page.ok ? await menuOnPage({ communityId: watch.communityId, url: watch.url, resourceId: watch.resourceId ?? null }) : null
      if (!menuOf) return page
      const menu = await runMenuWatch({ communityId: watch.communityId, url: watch.url, resourceId: menuOf, pageHash: hashes.menu }, budget, { full })
      return mergeSharedPage(hashes, page, menu)
    }
    return await readWebsite(watch.url)
  } catch (err) {
    // One broken watch must never stop the others, or go unrecorded.
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/** Runs it and saves the result. `alert` says whether this run broke a
 *  working watch or mended a broken one: the only times to email. `full`
 *  is the admin's "Check now": a page or menu is read by the AI whether or
 *  not it changed, and what it read is kept on the watch. */
/** Said of a watch the night's run stopped waiting for. */
export const TOOK_TOO_LONG = 'Took too long to read: the night’s run went on without it'

/** `reading`, or TOOK_TOO_LONG once the clock passes `giveUpAt`. A read
 *  can't be stopped from outside, so it is left behind: whatever it does
 *  after is not recorded. */
function orGiveUp(reading: Promise<WatchOutcome>, giveUpAt: number | undefined): Promise<WatchOutcome> {
  if (giveUpAt === undefined) return reading
  let timer: ReturnType<typeof setTimeout>
  const gaveUp = new Promise<WatchOutcome>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, error: TOOK_TOO_LONG }), Math.max(0, giveUpAt - Date.now()))
  })
  return Promise.race([reading, gaveUp]).finally(() => clearTimeout(timer))
}

/**
 * `giveUpAt` (the nightly run's): when to stop waiting for this watch's
 * read. Until Dec 29 one read that never came back held the whole run
 * until Vercel cut it off, with no finish on its record, the watches
 * behind it unread and nothing naming which it was (Dec 3, 4, 10, 17 and
 * 29). Now that watch is recorded as not working, by name, and the run
 * finishes.
 */
export async function runAndRecord(watch: Watch, now = new Date().toISOString(), budget?: MenuReadBudget, { full = false, giveUpAt }: { full?: boolean; giveUpAt?: number } = {}) {
  const outcome = await orGiveUp(runWatch(watch, budget, undefined, { full }), giveUpAt)
  const { update: ran, alert } = afterRun(watch, outcome, now)
  const update = stopsAfterNothing(watch, ran)
  if (Object.keys(update).length) await updateWatch(watch.communityId, watch.id, update)
  const recorded = { ...watch, ...update } as Watch
  return { outcome, alert, watch: { ...recorded, lastCheck: withoutListRead(recorded.lastCheck) } }
}
