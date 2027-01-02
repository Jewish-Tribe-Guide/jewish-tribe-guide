import { isEruv } from './eruv'
import { getAdminClient } from './supabase/admin'
import { withinOrLate } from './lateWork'
import { dayNumber, inTurn } from './inTurn'
import { listCategoriesUncached } from './categoryStore'
import { approvedIn, getResourceRowById, listResourcesForAdmin, normalizeRow } from './resourceStore'
import { listEruvimForAdmin } from './eruvStore'
import { findEruvStatusPages } from './eruvFind'
import { listMenuReadings } from './menuReadingStore'
import { readMenuAgain } from './menuPlaceRead'
import { findOnGoogle, loadGoogleJob } from './googleJobRun'
import { namesOverlap } from './googlePlaces'
import { listWatches } from './watchStore'
import { jobsOff } from './jobOff'
import { listLookRows, getNotThese, saveTry } from './lookAgainStore'
import { dueQueue, lookItems, pickFound, pickPage, LOOKS_PER_NIGHT, NEWSLETTERS_PER_NIGHT, byTurn, type Found, type LookAgainLoaded, type LookItem, type LookKind, type LookAgainRun } from './lookAgain'
import type { NightKindId } from './jobRuns'
import { needNewsletter } from './newsletterOffer'
import { findSignUp } from './newsletterSignUp'
import { communityInboundAddress } from './inboundEmail'
import type { Render } from './menuReader'
import { pageRenderer } from './renderPage'
import { fewAtATime } from './fewAtATime'

// Look again, on the server (lookAgain.ts): what it tries, each try, and the
// night's run (/api/cron/look-again). Server-only.

/** The job each kind is part of: turned off there, it's not tried here. */
const JOB_OF: Record<LookKind, NightKindId> = { eruv: 'eruvs', menu: 'menus', google: 'google', newsletter: 'newsletters' }

/** Everything Look again tries for a community, or has stopped trying. */
export async function loadLookAgain(community: string, now = Date.now()): Promise<LookAgainLoaded> {
  const [{ rows, available }, { eruvim }, { readings }, google, categories, { watches }, places] = await Promise.all([
    listLookRows(community),
    listEruvimForAdmin(community),
    listMenuReadings(community),
    loadGoogleJob(community, now),
    listCategoriesUncached(community),
    listWatches(community),
    listResourcesForAdmin(community),
  ])
  const failed = readings.filter((r) => r.status === 'failed')
  const live = places.filter((p) => p.status === 'approved')
  const nameOf = new Map(live.map((r) => [r.id, r.name]))
  // Groups, not places: an event isn't checked on Google either, but it
  // isn't one of these (Dec 6).
  const leftOut = approvedIn(places, categories.filter((c) => c.hasAddress === false))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((r) => r.name)
  const off = jobsOff(watches)
  const items = lookItems({
    eruvim,
    // A reading for a listing that's gone isn't anyone's to try.
    menus: failed.flatMap((r) => (nameOf.has(r.resourceId) ? [{ id: r.resourceId, name: nameOf.get(r.resourceId)!, reading: r }] : [])),
    google,
    // Nothing to sign up with where the site receives no email.
    newsletters: communityInboundAddress(community) ? needNewsletter(live.map(normalizeRow) as never[], categories, watches, new Date(now).toISOString().slice(0, 10)) : [],
    rows,
  }).filter((i) => !off.includes(JOB_OF[i.kind]))
  return { available, items, leftOut }
}

/** One try, saved: what it found, if anything. A menu read again is kept
 *  as its reading (proposed or failed again), so it finds nothing here;
 *  `read` says whether it could be read this time. */
export async function tryLook(
  community: string,
  item: Pick<LookItem, 'kind' | 'id' | 'name'>,
  apiKey: string | undefined,
  now = Date.now(),
  /** Awaited before the try is saved: the night's own save of it, once
   *  the night gave up waiting (lateWork.ts). */
  { ready, render }: { ready?: () => Promise<void>; /** The night's one browser; without it, one of its own. */ render?: Render | null } = {},
): Promise<{ found: boolean; read?: boolean }> {
  const at = new Date(now).toISOString()
  let found: Found | null = null
  let read: boolean | undefined
  if (item.kind === 'eruv') {
    const eruv = (await listEruvimForAdmin(community)).eruvim.find((e) => isEruv(e, item.id))
    if (eruv?.website) {
      const pages = await findEruvStatusPages(eruv.website)
      // A website that didn't open is a try that failed, not "nothing
      // found": Elkins Park's 404 read as all fine (the user, Nov 4).
      if ('error' in pages) throw new Error(`Its website didn’t open: ${pages.error}`)
      const page = pickPage(pages.found, await getNotThese(community, 'eruv', item.id))
      if (page) found = { url: page.url, status: page.status, words: page.words, at }
    }
  } else if (item.kind === 'google') {
    // Those said to be the wrong place aren't among them (findOnGoogle).
    const place = pickFound(await findOnGoogle(community, item.id), item.name, namesOverlap)
    if (place) found = { ...place, at }
  } else if (item.kind === 'newsletter') {
    const row = await getResourceRowById(community, item.id)
    const website = row && (normalizeRow(row) as { website?: string | null }).website
    if (website) {
      const own = render === undefined ? pageRenderer() : null
      try {
        const got = await findSignUp(website, own ? own.render : (render ?? null), { notThese: await getNotThese(community, 'newsletter', item.id) })
        if (got && 'error' in got) throw new Error(got.error)
        if (got) found = { form: got.url, at }
      } finally {
        await own?.close()
      }
    }
  } else {
    if (!apiKey) throw new Error('The AI reader isn’t set up here (no OPENAI_API_KEY).')
    read = (await readMenuAgain(community, item.id, apiKey))?.status === 'proposed'
  }
  await ready?.()
  await saveTry(community, item.kind, item.id, at, found)
  return { found: !!found, ...(read === undefined ? {} : { read }) }
}

/** Tried a night, the longest waiting first; none started after this long
 *  into the run's five minutes, and one try may take this long. */
export const LOOKS_FOR_MS = 200_000
export const LOOK_MS = 80_000
/** Websites looked at once for a newsletter. */
const NEWSLETTERS_AT_ONCE = 3

/** Every community's due, a few a night. A try that throws or takes too
 *  long is counted as tried all the same, so it goes to the back. */
export async function lookAgainNight(
  apiKey: string | undefined,
  { perNight = LOOKS_PER_NIGHT, forMs = LOOKS_FOR_MS, tryMs = LOOK_MS, now = Date.now }: { perNight?: number; forMs?: number; tryMs?: number; now?: () => number } = {},
): Promise<LookAgainRun> {
  const until = now() + forMs
  const { data: communities, error } = await getAdminClient().from('community').select('slug')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  const out = []
  // In turn, as their items are: the 200 seconds are for every community,
  // and the first in a fixed order could spend them all (Nov 20).
  const ordered = [...((communities ?? []) as { slug: string }[])].sort((a, b) => a.slug.localeCompare(b.slug))
  for (const { slug } of inTurn(ordered, dayNumber())) {
    const { available, items } = await loadLookAgain(slug, now())
    if (!available) return { skipped: 'migration 092 (look_again) not run' }
    // Without the AI, menus wait: the rest needs none.
    const queue = dueQueue(items.filter((i) => apiKey || i.kind !== 'menu'), now())
    let tried = 0
    let found = 0
    let failed = 0
    const attempt = async (item: LookItem, render?: Render | null) => {
      if (now() > until) return
      tried++
      const nothing = () => saveTry(slug, item.kind, item.id, new Date(now()).toISOString(), null).catch((err) => console.error(`[look-again] couldn’t save ${item.name}’s try:`, err))
      // One that takes too long is saved as found nothing at once; if it
      // finishes after all, what it found is saved after that (lateWork.ts).
      const result = await withinOrLate(
        tryMs,
        (ready) =>
          tryLook(slug, item, apiKey, now(), { ready, render }).catch((err) => {
            console.error(`[look-again] ${item.name} failed:`, err)
            return 'failed' as const
          }),
        nothing,
      )
      // Too long counts as failed, as one that threw does.
      if ('late' in result) {
        failed++
        await result.late
      } else if (result.value === 'failed') {
        failed++
        await nothing()
      } else if (result.value.found) found++
    }
    const [news, rest] = byTurn(queue)
    for (const item of rest.slice(0, perNight)) await attempt(item)
    // After the others, in what's left of the time. One browser for them
    // all, started only if a page needs drawing.
    if (news.length) {
      const browser = pageRenderer()
      try {
        await fewAtATime(news.slice(0, NEWSLETTERS_PER_NIGHT), NEWSLETTERS_AT_ONCE, (item) => attempt(item, browser.render))
      } finally {
        await browser.close()
      }
    }
    out.push({ community: slug, tried, found, failed, left: queue.length - tried })
  }
  return { communities: out }
}
