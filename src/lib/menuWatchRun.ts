import { getAdminClient } from '@/lib/supabase/admin'
import { jobsOff } from '@/lib/jobOff'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { getResourceRowById, normalizeRow } from '@/lib/resourceStore'
import { keepsMenuLink, menuWebsite, readElsewhere } from '@/lib/menuLink'
import { findMenus, isOrderingApp, menuPages, readMenu, readMenuPage, readMenus, troubleClause, type Render, type Trouble } from '@/lib/menuReader'
import { dateMenuDishes, getMenuReading, listMenuReadings, saveMenuReading } from '@/lib/menuReadingStore'
import { addWatch, listWatches, removeWatch } from '@/lib/watchStore'
import {
  changedMenuNote,
  dishesToLookFor,
  listedDishes,
  menuHash,
  menuMovedNote,
  MENU_AI_READS_PER_RUN,
  MENU_WATCH_CREATOR,
  menuWatchChanges,
  namedOnListing,
  newDishes,
  wantedMenuWatches,
  watchableMenuLink,
} from '@/lib/menuWatch'
import { checkFrom, pageCheck } from '@/lib/listingPageWatch'
import { samePage } from '@/lib/hoursJob'
import { pageRenderer } from '@/lib/renderPage'
import { itemsField } from '@/lib/listingView'
import type { Watch, WatchCheck, WatchOutcome } from '@/lib/watches'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource, ResourceRow } from '@/types'
import { readAll } from '@/lib/readAll'

// The menu watches' database and network half (menuWatch.ts has the rules).
// Server-only.

/** How many AI reads this run has left: one object shared by a cron run's
 *  watches, the menus' and the shul and mikvah pages' (listingPageRun.ts)
 *  alike. A run without one ("Check now", one watch) isn't limited.
 *  `drawUntil`: the time after which no menu page is drawn in a browser
 *  (renderPage.ts): the run's own last start (watchesRun.ts), so a draw
 *  never takes the run past its time. Every page that needs drawing is
 *  drawn before it, one at a time (drawOneAtATime).
 *  `searches`: how many websites it may search again for a menu whose page
 *  stopped opening (a few pages each, and one of the run's AI reads). */
export type MenuReadBudget = { aiReads: number; menuReads?: number; drawUntil?: number; searches?: number; compares?: number; timesReads?: number }

/** A menu's own AI reads per cron run, apart from the run's: taken first,
 *  and past them a menu takes from the run's as before. The menus are
 *  checked last, so on Oct 26 the shul and mikvah pages had spent the
 *  run's reads before any menu that changed got one: 1 of 22 reads was a
 *  menu, and a changed menu waited night after night (Goldie's, since
 *  Oct 22). */
export const MENU_READS_PER_RUN = 8

/** Takes up to `n` AI reads for a menu, its own first (MENU_READS_PER_RUN),
 *  then the run's: how many it got. */
function takeMenuReads(budget: MenuReadBudget, n: number): number {
  const own = Math.max(0, Math.min(n, budget.menuReads ?? 0))
  if (own) budget.menuReads! -= own
  const shared = Math.max(0, Math.min(n - own, budget.aiReads))
  budget.aiReads -= shared
  return own + shared
}

/** Listing pages a cron run may read again only because their listing
 *  changed (listingPageRun.ts), apart from the reads a page that changed
 *  gets, so they never crowd one out. 3 left 40-odd pages, compared with
 *  nothing since a morning of approvals (Oct 23), unread for days: a
 *  mikvah's checked date stayed where it was (Oct 26). */
export const LISTING_COMPARES_PER_RUN = 12

/** A shul's times pages a cron run may read, apart from the menus' reads:
 *  each once a week (listingPageRun.ts) and whenever it changes, and its
 *  calendar changes on the Sunday and the Thursday. Taken first; past it,
 *  a page takes from the run's reads as before. Every shul's page on the
 *  night its new week starts: 32 on Oct 26, when 20 left 9 for the next
 *  night, shown as read (the user: "really misleading"). */
export const TIMES_READS_PER_RUN = 40

/** Websites a cron run may search again. One left for want of budget fails
 *  as it did before, and is searched on a run with room. */
export const MENU_SEARCHES_PER_RUN = 1

/** `drawUntil`: when the run stops starting watches (MenuReadBudget). */
export function newMenuReadBudget(drawUntil?: number): MenuReadBudget {
  return { aiReads: MENU_AI_READS_PER_RUN, searches: MENU_SEARCHES_PER_RUN, compares: LISTING_COMPARES_PER_RUN, timesReads: TIMES_READS_PER_RUN, menuReads: MENU_READS_PER_RUN, ...(drawUntil === undefined ? {} : { drawUntil }) }
}

// ── Every menu that needs a browser, one at a time (Nov 29) ─────────────────
// Until Nov 29 a run drew one page a night (MENU_RENDERS_PER_RUN), a limit
// set on Oct 20 when the run had a minute for every watch. It has five
// minutes now and ends in about 90 seconds, and Philly's five menus a
// script draws (Mike's, Center City Pretzel, Insomnia, Shlomo's, LUHV)
// took turns: each read every fifth night, four unread every night, and
// after two nights To do showed them as not loading. Measured locally,
// each drew in 2–5 seconds. Now a run draws every one before drawUntil,
// one browser at a time: six watches run side by side, and six browsers
// at once in one function is memory nothing has measured.
let browserFree: Promise<void> = Promise.resolve()

/** Waits for the run's one browser; the answer frees it. */
function drawOneAtATime(): Promise<() => void> {
  let free!: () => void
  const mine = new Promise<void>((r) => (free = r))
  const turn = browserFree.then(() => free)
  browserFree = browserFree.then(() => mine)
  return turn
}

/** Gives every food place its menu watch, on its menu link or else the page
 *  its latest reading found the menu on (menuWatch.ts), and takes away the
 *  run's own watches on pages no place's menu is on any more. Never touches
 *  a watch an admin added. Returns what it did, for the run's log. `only`:
 *  that community's alone (the watches run a community at a time). */
export async function syncMenuWatches(only?: string): Promise<{ community: string; added: number; removed: number }[]> {
  const supabase = getAdminClient()
  const { data: communities, error } = await supabase.from('community').select('slug')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  const out = []
  for (const { slug } of (communities ?? []) as { slug: string }[]) {
    if (only && slug !== only) continue
    const categories = (await listCategoriesUncached(slug)).filter(keepsMenuLink)
    if (categories.length === 0) continue
    const { data: rows, error: listError } = await readAll((from, to) => supabase
      .from('resource')
      .select('*')
      .eq('community_id', slug)
      .eq('status', 'approved')
      .in(
        'category',
        categories.map((c) => c.id),
      ).order('id').range(from, to))
    if (listError) throw new Error(`Couldn’t list the food places: ${listError.message}`)
    const { watches, available } = await listWatches(slug)
    if (!available) continue
    // Menus turned off (jobOff.ts): no menu watch is added or taken away.
    if (jobsOff(watches).includes('menus')) continue
    // Before the menu_reading table exists, only menu links are watched.
    const { readings } = await listMenuReadings(slug)
    const wanted = wantedMenuWatches(categories, ((rows ?? []) as ResourceRow[]).map(normalizeRow), readings)
    const { add, remove } = menuWatchChanges(wanted, watches)
    let added = 0
    for (const w of add) {
      if (await addWatch(slug, { kind: 'website', url: w.url, resourceId: w.resourceId, label: w.label, createdBy: MENU_WATCH_CREATOR })) added++
    }
    for (const id of remove) await removeWatch(slug, id)
    out.push({ community: slug, added, removed: remove.length })
  }
  return out
}

/** The place whose menu link is a website page watch's own page, for the
 *  run to read its menu there too (sharedPageWatch.ts): the guide keeps
 *  one watch per page, so no menu watch is ever made for it (the Brazilian
 *  BBQ, the Kosher Grill; the user, Nov 4). Null for any other page. */
export async function menuOnPage(watch: Pick<Watch, 'communityId' | 'url' | 'resourceId'>): Promise<string | null> {
  if (!watch.resourceId) return null
  const row = await getResourceRowById(watch.resourceId, watch.communityId)
  if (!row || row.status !== 'approved') return null
  const listing = normalizeRow(row)
  const category = (await listCategoriesUncached(watch.communityId)).find((c) => c.id === listing.category)
  if (!category || !keepsMenuLink(category)) return null
  const link = watchableMenuLink(listing)
  return link && samePage(link, watch.url) ? listing.id : null
}

/** One food place's menu: read it, and when its words changed, have the AI
 *  read it and keep for an admin any dishes the listing doesn't have, and
 *  any it has that the menu no longer names (the user, Oct 21).
 *  `full` is the admin's "Check now" (the user, Oct 20): the AI reads it
 *  changed or not, and the result says which dishes it read and which the
 *  listing lacks. A reading the Main dishes tab already has for those
 *  dishes, waiting or skipped, isn't made again. */
export async function runMenuWatch(
  watch: Pick<Watch, 'communityId' | 'url' | 'resourceId' | 'pageHash'>,
  budget?: MenuReadBudget,
  opts: MenuWatchOpts = {},
): Promise<WatchOutcome> {
  const held: HeldRead = { from: null }
  try {
    return await readMenuWatch(watch, budget, opts, held)
  } finally {
    // Held for a drawn page that turned out not to need it: back for another.
    if (budget && held.from === 'menu') budget.menuReads = (budget.menuReads ?? 0) + 1
    if (budget && held.from === 'run') budget.aiReads++
  }
}

type MenuWatchOpts = { fetchImpl?: typeof fetch; apiKey?: string | undefined; full?: boolean; renderer?: ReturnType<typeof pageRenderer> | null }

/** The AI read a menu took before drawing its page, and from where, until
 *  it's spent (null). A drawn page comes out changed every time, so it
 *  always needs one, and drawing takes seconds: taken after, the quick
 *  menus beside it had spent the reads meanwhile, it was skipped, and the
 *  night's one draw was wasted on it. Oldest first, the same menu won the
 *  draw the next night and lost again (Shlomo's, LUHV Deli and Center City
 *  Pretzel, unread for 5–7 days by Nov 23). */
type HeldRead = { from: 'menu' | 'run' | null }

function holdMenuRead(budget: MenuReadBudget): HeldRead['from'] {
  if ((budget.menuReads ?? 0) > 0) {
    budget.menuReads!--
    return 'menu'
  }
  if (budget.aiReads > 0) {
    budget.aiReads--
    return 'run'
  }
  return null
}

async function readMenuWatch(
  watch: Pick<Watch, 'communityId' | 'url' | 'resourceId' | 'pageHash'>,
  budget: MenuReadBudget | undefined,
  opts: MenuWatchOpts,
  held: HeldRead,
): Promise<WatchOutcome> {
  if (!watch.resourceId) return { ok: false, error: 'This menu watch isn’t tied to a listing' }
  const row = await getResourceRowById(watch.resourceId, watch.communityId)
  if (!row || row.status !== 'approved') return { ok: false, error: 'The place this menu belongs to isn’t in the guide any more' }
  const listing = normalizeRow(row)
  const category = (await listCategoriesUncached(watch.communityId)).find((c) => c.id === listing.category)
  if (!category || !keepsMenuLink(category)) return { ok: false, error: 'The place this menu belongs to has no list of dishes' }

  // A menu drawn by a script is drawn in a browser: always for "Check now",
  // before the run's last start for the daily run. One left undrawn for want
  // of time or a read isn't a failure: it's read on a run with room. Nor for want
  // of the browser itself (dev's runner had none, Nov 2): that's ours, and
  // held against the place it put a false "Main dishes didn't load" in To do.
  let undrawn = false
  // The run's one browser, while this menu has it (drawOneAtATime).
  const browser: { free?: () => void } = {}
  const renderer = opts.renderer === undefined ? pageRenderer() : opts.renderer
  const render: Render | null =
    renderer?.render
      ? async (url, trouble) => {
          if (budget && !opts.full) {
            const late = () => budget.drawUntil !== undefined && Date.now() > budget.drawUntil
            if (late()) {
              undrawn = true
              return null
            }
            // No read left to read it: not drawn, for a run with one.
            held.from ??= holdMenuRead(budget)
            if (!held.from) {
              undrawn = true
              return null
            }
            browser.free ??= await drawOneAtATime()
            // Waited past the run's last start for its turn: the next night's.
            if (late()) {
              undrawn = true
              return null
            }
          }
          return renderer.render!(url, (t) => {
            if (t.why === 'no_browser') undrawn = true
            trouble?.(t)
          })
        }
      : null
  const apiKey = 'apiKey' in opts ? opts.apiKey : process.env.OPENAI_API_KEY
  // Why it couldn't be read, the first reason, for the watch's error.
  const trouble: { t?: Trouble } = {}
  let source
  // What became of a search for where the menu is now, said after why.
  let afterwards = ''
  try {
    source = await readMenuPage(watch.url, { fetchImpl: opts.fetchImpl, render, trouble: (t) => void (trouble.t ??= t) })
    if (!source && !undrawn) afterwards = await lookElsewhere(watch, listing, category, budget, { apiKey, full: opts.full, fetchImpl: opts.fetchImpl, render })
  } finally {
    await renderer?.close()
    browser.free?.()
  }
  if (!source && undrawn) return { ok: true, filed: 0, skipped: true }
  if (!source) {
    return {
      ok: false,
      error: `${trouble.t ? `Couldn’t read the menu: ${troubleClause(trouble.t)}` : 'Couldn’t read the menu (blocked, moved, or built in the browser)'}${afterwards}`,
      ...(opts.full ? { check: { what: 'dishes', from: null, result: 'unreadable', read: [], differences: [], queue: null } as const } : {}),
    }
  }
  const pageHash = menuHash(source)
  const changed = !!watch.pageHash && watch.pageHash !== pageHash
  // The first read sets the baseline; an unchanged menu is left alone, but
  // still names the dishes it named, so their dates move (withMenuChecked):
  // not one the last read found missing from it, still waiting or skipped.
  const field = itemsField(category)
  // Unchanged, but with dishes its last read never looked for (added since,
  // by hand): read again for them, from the run's AI reads (the user, Oct 26).
  // Branches sharing this page share its watch (wantedMenuWatches), so
  // their dishes are looked for here too: until Nov 19 only the first
  // branch's were, and a dish added by hand to another branch alone
  // (Dottie's, Rita's) was never looked for. Each by its own reading, or
  // the first branch's when it has none yet: what this page was read for.
  const branches = await branchesOn(watch, listing, category)
  let lookingFor: string[] = []
  if (!opts.full && !changed) {
    const kept = watch.pageHash && field ? await getMenuReading(watch.communityId, listing.id) : null
    lookingFor = dishesToLookFor({ dishes: listedDishes(listing, category), menuDated: menuDated(listing) }, kept)
    if (kept) {
      for (const branch of branches) {
        const own = (await getMenuReading(watch.communityId, branch.id)) ?? kept
        lookingFor = unionNames(lookingFor, dishesToLookFor({ dishes: listedDishes(branch, category), menuDated: menuDated(branch) }, own))
      }
    }
    if (!lookingFor.length) {
      // Only after a kept reading found dishes on it: dishes dated before
      // readings were kept, on a page no read has named them from, aren't
      // "seen" because it didn't change (Charlie was a sinner., Oct 27).
      // Those dated from it and those its kept reading found, waiting or
      // skipped too: one people added, once found, is never looked for
      // again, so it would never get a date (Dottie's Donuts, Oct 28).
      if (watch.pageHash && field && kept?.dishes.length) {
        const missing = new Set((kept?.missing ?? []).map((n) => n.trim().toLowerCase()))
        const named = [...new Set([...menuDated(listing), ...kept.dishes.map((d) => d.name)])].filter((n) => !missing.has(n.trim().toLowerCase()))
        await dateFromMenu(watch, listing, category, field.key, named, branches)
      }
      return { ok: true, filed: 0, pageHash }
    }
  }

  // Changed (or looking for dishes). Without the AI, or with this run's
  // reads spent, the old fingerprint stays, so the change is still news
  // next time; dishes looked for are looked for on a run with room.
  if (!apiKey) {
    if (!opts.full) return { ok: true, filed: 0 }
    return { ok: true, filed: 0, check: { what: 'dishes', from: checkFrom(source), result: 'nothing', read: [], differences: [], queue: null, note: 'The AI isn’t set up here, so the menu wasn’t read.' } }
  }
  if (budget && !opts.full) {
    if (held.from) held.from = null
    else if (!takeMenuReads(budget, 1)) return { ok: true, filed: 0, skipped: true }
  }
  // A dish any branch on this page lists is asked about, and isn't news
  // to the first branch; one missing is said on the branch that lists it.
  const ownListed = listedDishes(listing, category)
  const listed = branches.reduce((all, b) => unionNames(all, listedDishes(b, category)), ownListed)
  let read
  try {
    // With the rest of its menu on the website (menuPages), so a dish
    // from another page isn't "not on the menu"; each page an AI read.
    const website = menuWebsite(listing, category)
    const pages = menuPages(source, website ? await findMenus(website, { fetchImpl: opts.fetchImpl }).catch(() => []) : [])
    const reading = budget && !opts.full ? pages.slice(0, 1 + takeMenuReads(budget, pages.length - 1)) : pages
    read = reading.length > 1 ? (await readMenus(reading, listing.name, { apiKey, fetchImpl: opts.fetchImpl, listed }))! : await readMenu(source, listing.name, { apiKey, fetchImpl: opts.fetchImpl, listed })
  } catch (err) {
    return { ok: false, error: `${changed ? 'The menu changed, and the AI' : 'The AI'} couldn’t read it (${err instanceof Error ? err.message : String(err)})` }
  }
  const found = newDishes(read.dishes, listed)
  const missingFrom = (names: readonly string[]) => {
    const on = new Set(names.map((n) => n.trim().toLowerCase()))
    return (read.missing ?? []).filter((n) => on.has(n.trim().toLowerCase()))
  }
  const missing = missingFrom(ownListed)
  const check = (queue: WatchCheck['queue']) =>
    pageCheck('dishes', checkFrom(source, { pictures: read.fromPictures }), read.dishes.length ? [read.dishes.map((d) => d.name).join(', ')] : [], {
      differences: [
        ...(found.length ? [`Not on the listing: ${found.map((d) => d.name).join(', ')}`] : []),
        ...(missing.length ? [`Not on the menu: ${missing.join(', ')}`] : []),
      ],
      queue,
    })
  // Every listed dish it named is dated from it, whatever else waits for
  // an admin: it was on the menu today (the user, Oct 28). One it found
  // missing isn't among them.
  if (field) await dateFromMenu(watch, listing, category, field.key, read.dishes.map((d) => d.name), branches)
  // A branch's own missing dishes wait on that branch's Main dishes tab.
  let branchFiled = 0
  for (const branch of branches) {
    const gone = missingFrom(listedDishes(branch, category))
    if (gone.length && (await fileReading(watch, branch.id, read, [], gone, changed || !lookingFor.length))) branchFiled++
  }
  if (found.length === 0 && missing.length === 0) return { ok: true, filed: branchFiled, pageHash, check: check(branchFiled ? 'filed' : null) }
  if (!(await fileReading(watch, listing.id, read, found, missing, changed || !lookingFor.length))) {
    return { ok: true, filed: branchFiled, pageHash, check: check(branchFiled ? 'filed' : 'before') }
  }
  return { ok: true, filed: 1 + branchFiled, pageHash, check: check('filed') }
}

/** Saves a reading for one listing, waiting on its Main dishes tab, unless
 *  it says nothing its reading waiting or skipped hasn't said. Until Nov 18
 *  only "Check now" looked, so any change to the page (a price, a special)
 *  brought dishes an admin skipped back as new. Whether it saved. */
async function fileReading(
  watch: Pick<Watch, 'communityId' | 'url'>,
  id: string,
  read: Awaited<ReturnType<typeof readMenu>>,
  found: ReturnType<typeof newDishes>,
  missing: string[],
  changed: boolean,
): Promise<boolean> {
  const kept = await getMenuReading(watch.communityId, id)
  const lower = (n: string) => n.trim().toLowerCase()
  const had = new Set((kept?.dishes ?? []).map((d) => lower(d.name)))
  const hadMissing = new Set((kept?.missing ?? []).map(lower))
  if (
    kept &&
    (kept.status === 'proposed' || kept.status === 'skipped') &&
    found.every((d) => had.has(lower(d.name))) &&
    missing.every((n) => hadMissing.has(lower(n)))
  ) {
    return false
  }
  await saveMenuReading(watch.communityId, id, {
    status: 'proposed',
    sourceUrl: read.sourceUrl ?? watch.url,
    dishes: read.dishes,
    missing,
    note: changedMenuNote(found, missing, changed),
    model: read.model,
  })
  return true
}

/** Names from both, once each, ignoring case. */
function unionNames(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set(a.map((n) => n.trim().toLowerCase()))
  return [...a, ...b.filter((n) => !seen.has(n.trim().toLowerCase()) && seen.add(n.trim().toLowerCase()))]
}

/** A watched menu page that stopped opening (the user, Oct 21): its website
 *  is searched again, the way the Main dishes tab finds a menu (findMenus),
 *  for the page the menu is on now. One found is saved as a reading from
 *  there, waiting on the Main dishes tab: approving it makes that page the
 *  menu link, and the watch follows. The watch keeps failing till then, so
 *  the admin is told, and says where the menu went.
 *
 *  Not searched again: a place whose latest reading is already from another
 *  page (waiting, or decided), or with no website or AI; nor, on the daily
 *  run, past its budget. Returns what to add to the watch's error. */
async function lookElsewhere(
  watch: Pick<Watch, 'communityId' | 'url'>,
  listing: DirectoryResource,
  category: CategoryConfig,
  budget: MenuReadBudget | undefined,
  opts: { apiKey: string | undefined; full?: boolean; fetchImpl?: typeof fetch; render: Render | null },
): Promise<string> {
  const website = menuWebsite(listing, category)
  if (!website || !opts.apiKey) return ''
  const kept = await getMenuReading(watch.communityId, listing.id)
  const other = kept && kept.status !== 'failed' && kept.sourceUrl && kept.sourceUrl !== watch.url && /^https?:\/\//i.test(kept.sourceUrl) ? kept.sourceUrl : null
  if (other) return `. Its menu was last read from ${other}: see the Main dishes tab.`
  if (budget && !opts.full) {
    if ((budget.searches ?? 0) <= 0 || !takeMenuReads(budget, 1)) return ''
    budget.searches!--
  }
  const notFound = '. Its website was searched again, and no other page on it has the menu.'
  const pages = (await findMenus(website, { fetchImpl: opts.fetchImpl, render: opts.render })).filter((p) => p.url !== watch.url)
  if (!pages.length) return notFound
  const listed = listedDishes(listing, category)
  // Within the run's minute: the AI reads one page after another.
  const read = await readMenus(pages, listing.name, { apiKey: opts.apiKey, fetchImpl: opts.fetchImpl, listed, budgetMs: 15_000 }).catch(() => null)
  const url = read?.dishes.length ? read.sourceUrl : null
  if (!read || !url || url === watch.url || isOrderingApp(url) || readElsewhere(url, website, null)) return notFound
  const missing = read.missing ?? []
  await saveMenuReading(watch.communityId, listing.id, {
    status: 'proposed',
    sourceUrl: url,
    dishes: read.dishes,
    missing,
    note: menuMovedNote(url, newDishes(read.dishes, listed), missing),
    model: read.model,
  })
  return `. Its menu was found at ${url}, waiting on the Main dishes tab.`
}

/** Dates the dishes a read of this page named, on its listing and on every
 *  other branch whose menu link is the same page: two branches sharing a
 *  menu share one watch (wantedMenuWatches), which dated only its own
 *  listing, so Playa Bowls' second branch kept Oct 18 (the user, Oct 28).
 *  Each branch by its own names for them (namedOnListing). */
async function dateFromMenu(watch: Pick<Watch, 'communityId' | 'url'>, listing: DirectoryResource, category: CategoryConfig, fieldKey: string, names: readonly string[], branches?: DirectoryResource[]): Promise<void> {
  if (!names.length) return
  await dateMenuDishes(watch.communityId, listing.id, fieldKey, names)
  for (const branch of branches ?? (await branchesOn(watch, listing, category))) {
    await dateMenuDishes(watch.communityId, branch.id, fieldKey, namedOnListing(listedDishes(branch, category), names))
  }
}

/** The other live listings in its category whose menu link is this page. */
async function branchesOn(watch: Pick<Watch, 'communityId' | 'url'>, listing: DirectoryResource, category: CategoryConfig): Promise<DirectoryResource[]> {
  const { data, error } = await readAll((from, to) => getAdminClient().from('resource').select('*').eq('community_id', watch.communityId).eq('status', 'approved').eq('category', category.id).order('id').range(from, to))
  if (error) {
    console.error(`[menu-watch] couldn’t list ${listing.name}’s branches:`, error.message)
    return []
  }
  return ((data ?? []) as ResourceRow[]).map(normalizeRow).filter((b) => b.id !== listing.id && watchableMenuLink(b) === watch.url)
}

/** The dishes the listing has dated from its menu (details.itemMenu). */
function menuDated(listing: DirectoryResource): string[] {
  const all = listing.itemMenu
  if (!all || typeof all !== 'object') return []
  return Object.values(all as Record<string, unknown>).flatMap((m) => (m && typeof m === 'object' ? Object.keys(m) : []))
}
