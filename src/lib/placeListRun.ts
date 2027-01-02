// One run of a list of places given in Add's box (placeListWatch.ts has
// the rules): open its page, and if its words changed have the AI read it
// (placeListRead.ts); draft each place on it the guide lacks, as when it
// was given (placeListDraft.ts), and file one card for each place that
// says its certifier and is no longer on it. Changes no listing but to
// date the hechsher of the places the list agrees with, as every kosher
// list does. Server-only.
//
// Run nightly by /api/cron/watches with the other watches, and once in
// full when the list is given (api/admin/drafts).

import { listPageChoices, readListPages, type ListOf } from './listOf'
import { pageTitle } from './placeDraftGiven'
import { sameRow, unaccounted, type Row } from './listRules'
import { reportServerError } from './serverError'
import type { CategoryConfig } from '@/lib/categories'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { readCommunity, type Community } from '@/lib/communityStore'
import { KOSHER_SECTION } from '@/lib/boxDates'
import { pageTextHash } from '@/lib/eventsPageReader'
import { withReaderVersion } from '@/lib/readerVersion'
import { canAskGoogle } from '@/lib/googlePlaces'
import { extractText, getDocumentProxy } from 'unpdf'
import { listPieces } from '@/lib/listPieces'
import { looksLikeList } from '@/lib/listHandRules'
import { pageLinks, readPageIs } from '@/lib/pageIsList'
import { fetchPublic, htmlToText } from '@/lib/menuReader'
import type { MenuReadBudget } from '@/lib/menuWatchRun'
import { drawnInTurn } from '@/lib/nightDraw'
import { knownPlace } from '@/lib/placeDraftParts'
import { draftReach, type DraftReach, type DraftSubmission, type KnownPlace } from '@/lib/placeDraftRun'
import { draftList } from '@/lib/placeListDraft'
import { readPlaceListTwice, type ListRead } from '@/lib/placeListRead'
import { LIST_NEW_PER_NIGHT, keptPlace, knownByName, listGoneFiled, listGoneNote, listStanding, listWatchName, partHash, tooManyGone, waitingNamedOnList, type ListGone, listAdds, listAddNote, withListLinks, stillLinked, refusedChange, refusedNew, keptRows, rowsGone, leftListNote, type Refused, isPlaceListWatch, anothersToSay, } from '@/lib/placeListWatch'
import { readAll } from '@/lib/readAll'
import { pageRenderer } from '@/lib/renderPage'
import { listResourcesForAdmin } from '@/lib/resourceStore'
import { confirmFromSource } from '@/lib/sourceConfirm'
import { withPhoto } from '@/lib/draftPhoto'
import { listPendingSubmissions, replacePendingSuggestion, submitListingCreate, submitListingDelete, submitListingUpdate } from '@/lib/submissionStore'
import { getAdminClient } from '@/lib/supabase/admin'
import { listWatches } from '@/lib/watchStore'
import { listCheck, listDifference, type ListRead as KeptRead, type Watch, type WatchOutcome } from '@/lib/watches'
import { WATCH_FETCH_HEADERS } from '@/lib/websiteWatch'
import type { ResourceRow, ResourceSubmission } from '@/types'

/** A list given in full is read as the Add box always read one: its first
 *  places' own sites too, until this long after it started, then with
 *  their sites unread, and none started after the stop. */
const FULL_QUICK_MS = 150_000
const FULL_STOP_MS = 225_000
/** A night's new places are filed with their own sites unread (no AI read
 *  beyond the list's own), and none started after this long. */
const NIGHT_STOP_MS = 90_000

type Page = { url: string; body: string }

/** A place this list's drafts or cards were about before, whatever became
 *  of them. */
type Earlier = { id: string; status: string; payload: Record<string, unknown> }

export type ListGuide = {
  community: Pick<Community, 'region' | 'mapCenterLabel' | 'name' | 'timezone' | 'mapCenter'>
  categories: CategoryConfig[]
  /** The guide's places, live and archived. */
  rows: ResourceRow[]
  /** New places waiting in To do, from anyone. */
  pending: { id: string; payload: Record<string, unknown>; note?: string | null }[]
  /** Everything filed from this list before. */
  earlier: Earlier[]
  /** The certifiers that have a list of their own in this guide: what
   *  another list says of them in passing is theirs to say (rowCerts). */
  ownLists?: string[]
  /** Every suggestion about a listing an admin has turned down, from
   *  anyone: what they refused isn't asked again (refusedNew). */
  refused?: Refused[]
}

/** How the run reaches the page, the AI, Google and the database: the real
 *  ones unless a test gives its own. */
export type ListRunReach = {
  /** The list's page; `undrawn` when it needed a browser the night had no
   *  turn for. */
  open: (url: string) => Promise<Page | { undrawn: true } | null>
  /** The list's own words, when they aren't the page's: the page a link
   *  leads to, or the file ("See Complete Listing", KCL's PDF). Null: the
   *  page is the list, or nothing says otherwise. */
  listBehind?: (page: Page) => Promise<{ text: string; url: string } | { error: string } | null>
  readList: (who: string, url: string, text: string, of: ListOf) => Promise<ListRead>
  /** On a list of places: which of the guide's pages each is for. */
  listPages: NonNullable<DraftReach['listPages']>
  /** A guide place that has left a list of places: proposed for removal. */
  fileOff: (community: string, id: string, note: string, extra: Record<string, unknown>, by: { name: string }) => Promise<void>
  guide: (community: string, url: string) => Promise<ListGuide>
  drafting: (guide: ListGuide) => DraftReach
  fileNew: (community: string, draft: DraftSubmission) => Promise<void>
  fileGone: (community: string, gone: ListGone<ResourceRow>, payload: ResourceSubmission, note: string, by: { name: string }) => Promise<void>
  confirm: (community: string, ids: readonly string[], who: string) => Promise<number>
  /** Rows of a list nothing accounts for: our fault, told to the site owner. */
  reportLost: (community: string, url: string, rows: readonly string[]) => void
  /** A new place waiting in To do, with what the list says of it put in.
   *  False when it's no longer waiting (decided meanwhile). */
  amend: (community: string, id: string, payload: ResourceSubmission, note: string | null) => Promise<boolean>
}

/** What a run says when a list's page gave it no place at all. */
export const NO_PLACES_READ = 'Read no places from this list; its page may have changed. Nothing filed.'

/** The files a page links (PDFs), by their addresses. */
export function listFiles(html: string, base: string): string[] {
  return pageLinks(html, base).map((l) => l.url).filter((u) => /\.pdf(?:[?#]|$)/i.test(u)).sort()
}

/** A list with nothing on any row but a name. */
export const bareNames = (places: readonly { address?: string; city?: string; phone?: string }[]) => places.length > 0 && places.every((p) => !p.address?.trim() && !p.city?.trim() && !p.phone?.trim())

/** A file's words: a PDF's text, a line to a line. */
async function fileText(url: string): Promise<string | { error: string }> {
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, cache: 'no-store', signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return { error: `The list’s file answered ${res.status}` }
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(await res.arrayBuffer())), { mergePages: true })
    return String(text)
  } catch (err) {
    return { error: `Couldn’t read the list’s file (${err instanceof Error ? err.message : String(err)})` }
  }
}

/** The certifiers with a list of their own among a guide's sources, other
 *  than this one: each list is named for its certifier. */
export function ownListsOf(watches: readonly Pick<Watch, 'kind' | 'url' | 'label' | 'active' | 'createdBy'>[], url: string): string[] {
  return watches
    .filter((w) => w.active && w.url !== url)
    .flatMap((w) => (isPlaceListWatch({ createdBy: w.createdBy ?? null }) && w.label ? [w.label] : []))
}

async function readGuide(community: string, url: string): Promise<ListGuide> {
  const supabase = getAdminClient()
  const from = (path: string) =>
    readAll((a, b) => supabase.from('submission').select('id,status,payload').eq('community_id', community).eq(path, url).order('id').range(a, b))
  const [c, categories, rows, pending, drafts, cards, turnedDown, watched] = await Promise.all([
    readCommunity(community),
    listCategoriesUncached(community),
    listResourcesForAdmin(community),
    listPendingSubmissions(community),
    from('payload->draft->>given'),
    from('payload->listGone->>list'),
    readAll((x, y) => supabase.from('submission').select('operation,target_id,payload').eq('community_id', community).eq('status', 'rejected').eq('target_type', 'listing').order('id').range(x, y)),
    listWatches(community),
  ])
  const failed = drafts.error ?? cards.error ?? turnedDown.error
  if (failed) throw new Error(`Couldn’t read earlier suggestions: ${failed.message}`)
  return {
    community: c,
    categories,
    rows,
    pending: pending.filter((s) => s.operation === 'create' && s.target_type === 'listing').map((s) => ({ id: s.id, payload: s.payload as Record<string, unknown>, note: (s as { note?: string | null }).note ?? null })),
    earlier: [...((drafts.data ?? []) as Earlier[]), ...((cards.data ?? []) as Earlier[])],
    ownLists: ownListsOf(watched.watches, url),
    refused: ((turnedDown.data ?? []) as { operation: string; target_id: string | null; payload: Record<string, unknown> | null }[]).map((r) => ({ operation: r.operation, targetId: r.target_id, payload: r.payload })),
  }
}

function realReach(apiKey: string | undefined, budget: MenuReadBudget | undefined, full: boolean): ListRunReach {
  return {
    async open(url) {
      const plain = await fetchPublic(url, { headers: WATCH_FETCH_HEADERS }).catch(() => null)
      if (plain?.type === 'html' && htmlToText(plain.body).length > 400) return { url: plain.url, body: plain.body }
      // Almost no words: drawn in a browser, by the night's rules for it.
      const drawer = pageRenderer()
      const drawing = drawer.render ? drawnInTurn(drawer.render, budget && !full ? budget : null) : null
      try {
        const drawn = drawing ? await drawing.render(url).catch(() => null) : null
        if (drawn) return { url: drawn.url, body: drawn.body }
        if (drawing?.state.undrawn) return { undrawn: true }
        return plain?.type === 'html' ? { url: plain.url, body: plain.body } : null
      } finally {
        await drawer.close()
        drawing?.done()
      }
    },
    // Twice, as one (mergeListReads): only on a night the list's words changed.
    readList: (who, url, text, of) => readPlaceListTwice(who, url, text, { apiKey: apiKey!, of }),
    listPages: (title, places, pages) => readListPages(title, places, pages, { apiKey: apiKey! }),
    fileOff: async (community, id, note, extra, by) => void (await submitListingDelete(community, id, note, by, extra)),
    // Asked of the reader, checked (pageIsList.ts): the page a link leads
    // to, or the file.
    async listBehind(page) {
      if (!apiKey) return null
      const is = await readPageIs(htmlToText(page.body), pageLinks(page.body, page.url), { apiKey })
      if (is.kind !== 'links') return null
      if (is.file) {
        const text = await fileText(is.url)
        return typeof text === 'string' ? { text, url: is.url } : text
      }
      const linked = await fetchPublic(is.url, { headers: WATCH_FETCH_HEADERS }).catch(() => null)
      return linked?.type === 'html' ? { text: htmlToText(linked.body), url: linked.url } : { error: 'Couldn’t open the page the list is on' }
    },
    guide: readGuide,
    reportLost: (community, url, rows) => reportServerError('[lists] rows of a list nothing accounts for:', new Error(`${community}, ${url}: ${rows.slice(0, 20).join('; ')}`)),
    drafting: (guide) => draftReach(apiKey!, guide.community),
    fileNew: async (community, draft) => void (await submitListingCreate(community, await withPhoto(community, draft))),
    fileGone: async (community, gone, payload, note, by) => void (await submitListingUpdate(community, gone.listing.id, payload, note, by)),
    confirm: (community, ids, who) => confirmFromSource(community, ids, who, [KOSHER_SECTION]),
    amend: replacePendingSuggestion,
  }
}

export async function runPlaceListWatch(
  watch: Pick<Watch, 'communityId' | 'url'> & Partial<Pick<Watch, 'label' | 'pageHash' | 'lastCheck'>>,
  budget?: MenuReadBudget,
  {
    full = false,
    now = Date.now,
    apiKey = process.env.OPENAI_API_KEY,
    reach: given,
    unhurried = false,
    of = 'kosher',
  }: {
    /** The list just given, or Check now: read by the AI whether or not
     *  the page changed, and its new places' own sites read too. */
    full?: boolean
    now?: () => number
    apiKey?: string
    reach?: Partial<ListRunReach>
    /** Every place read in full, its own site too, and those there is no
     *  time for left to the next run: a new city's finder, which runs again
     *  until none is left (cityFinder.ts). */
    unhurried?: boolean
    /** What the list is of (listOf.ts). A list of places is read, matched
     *  and drafted as a certifier's is; what differs is that each place goes
     *  on the page it is for, and that nothing is said of any place's
     *  certifier. */
    of?: ListOf
  } = {},
): Promise<WatchOutcome> {
  const reach = { ...realReach(apiKey, budget, full), ...given }
  const community = watch.communityId
  const url = watch.url
  const who = watch.label?.trim() || new URL(url).hostname.replace(/^www\./, '')
  const started = now()

  const page = await reach.open(url)
  if (page && 'undrawn' in page) return { ok: true, filed: 0, skipped: true }
  if (!page) return { ok: false, error: 'Couldn’t open this list' }
  const pageText = htmlToText(page.body)
  // The page's words and the files it links: a list kept as a file has a
  // new address with each edition (KCL's), and the page's words don't change.
  // And the list reader's version: a fix to it reads every list once more
  // (readerVersion.ts).
  const hash = withReaderVersion(pageTextHash(`${pageText}\n${listFiles(page.body, page.url ?? url).join('\n')}`), 'list')
  const last = watch.pageHash ?? null
  // The same words as the last reading: nothing to read. One that wasn't
  // whole is read once more (partHash).
  if (!full && last === hash) return { ok: true, filed: 0, pageHash: hash }
  if (!apiKey && !given?.readList) return { ok: false, error: 'The AI isn’t set up to read this list' }
  if (budget && !full) {
    if (budget.aiReads <= 0) return { ok: true, filed: 0, skipped: true }
    // A long list is read a piece at a time: each piece is one of the
    // night's reads, though a list is never refused for being long.
    budget.aiReads = Math.max(0, budget.aiReads - listPieces(pageText).length)
  }

  // Where the list's words are: this page, or what it links to.
  const behind = looksLikeList(pageText) || !reach.listBehind ? null : await reach.listBehind(page).catch(() => null)
  if (behind && 'error' in behind) return { ok: false, error: behind.error }
  const text = behind?.text ?? pageText
  const reading = await reach.readList(who, url, text, of)
  // The list's own page for each place, from the page's links.
  const read = { ...reading, places: withListLinks(reading.places, page.body, page.url ?? url) }
  if (read.places.length === 0) return { ok: false, error: NO_PLACES_READ }

  const places = of === 'places'
  const guide = await reach.guide(community, url)
  const byId = new Map(guide.categories.map((c) => [c.id, c]))
  const listed: KnownPlace[] = guide.rows.map((r) => knownPlace(r.id, r.name, r.details as Record<string, unknown>, byId.get(r.category), { address: r.address, phone: r.phone }))
  // Waiting, from anyone; and what this list's own drafts were, approved
  // or not: one an admin turned down isn't drafted again.
  const drafted = [...guide.pending, ...guide.earlier.filter((e) => !listGoneFiled(e.payload) && !guide.pending.some((p) => p.id === e.id))]
  const waiting: (KnownPlace & { address: string | null })[] = drafted.map((s) => {
    const p = s.payload as { name?: string; address?: string; category?: string; details?: Record<string, unknown> }
    return { ...knownPlace(s.id, p.name ?? '', p.details, byId.get(p.category ?? '')), address: p.address ?? null }
  })

  // ── Places already waiting that the list names ──────────────────────────
  // Given by name before the list was: the list says its certifier and
  // its Meat, Dairy or Parve of them too (waitingNamedOnList). Only from
  // a list read whole, as with what it says has left.
  let amended = 0
  if (!places && read.whole && read.notOnPage === 0) {
    for (const w of waitingNamedOnList(who, url, read.places, guide.pending, guide.categories)) {
      if (await reach.amend(community, w.id, w.payload as unknown as ResourceSubmission, w.note ?? null).catch(() => false)) amended++
    }
  }

  // ── Places on the list the guide lacks ──────────────────────────────────
  const names = [...guide.rows.map((r) => ({ name: r.name, address: r.address, phone: r.phone, details: r.details as Record<string, unknown> })), ...waiting]
  // (A maker, a bottler or an institution's kitchen is left out by the
  // reading itself: the reader is asked, and its rows are not in `read`.)
  const refused = guide.refused ?? []
  // Nor one an admin has turned down as new, whoever suggested it.
  // Nor one the list names only under a certifier with a list of its own here.
  // A list of bare names (no address, town or phone on any row) isn't
  // looked for on its own at night, nor does it mark a guide place that
  // doesn't say the certifier (kclWatch.ts's rule, for any list). When an
  // admin gives it, its names are looked for inside the community's own
  // area, each drafted with "Is this the place?" (findGiven, nameAlone).
  // Until Dec 31 it drafted nothing then either, and nobody was told
  // (Nashville's list: 15 places). What isn't drafted is said by name.
  const bare = bareNames(read.places)
  const unlisted = read.places.filter((p) => (places || !anothersToSay(p, guide.ownLists ?? [])) && !knownByName(p, names) && !refusedNew(p, refused))
  const wanted = bare && !full ? [] : unlisted
  // Each on the page it is for; one that is for none is said by name.
  const onto = places ? await reach.listPages(pageTitle(page.body) || who, wanted, listPageChoices(guide.categories)) : []
  const lacking = places ? wanted.flatMap((p, i) => (onto[i] ? [{ ...p, page: onto[i]! }] : [])) : wanted
  const noPage = places ? wanted.filter((_, i) => !onto[i]) : []
  const tonight = full ? lacking : lacking.slice(0, LIST_NEW_PER_NIGHT)
  let count: { drafted: number; notReached: number; notFoundNames?: string[]; notReachedNames?: string[]; tooFarNames?: string[]; together?: string[]; met?: Row[] } = { drafted: 0, notReached: 0 }
  let unasked = false
  if (tonight.length) {
    // No Google to find them on: left, and said (below).
    if (!canAskGoogle() && !given?.drafting) unasked = true
    else {
      const drafting = reach.drafting(guide)
      try {
        count = await draftList(
          { who, url, page, of },
          { community: guide.community, categories: guide.categories, listed, waiting },
          { ...drafting, readList: async () => ({ ...read, places: tonight }) },
          { now, quickAfter: unhurried ? Infinity : full ? started + FULL_QUICK_MS : 0, stopAfter: started + (full ? FULL_STOP_MS : NIGHT_STOP_MS), file: (d) => reach.fileNew(community, d) },
        )
      } finally {
        await drafting.close?.().catch(() => {})
      }
    }
  }
  // Names no one looked for: not left for another night, which won't look either.
  const notLooked = !bare ? [] : !full || unasked ? unlisted.map((p) => p.name) : (count.notReachedNames ?? [])
  const notReached = bare ? 0 : count.notReached + (lacking.length - tonight.length)

  // ── Places that say its certifier and aren't on it ─────────────────────
  // Only from a list read whole, every name of it found in the page's own
  // words: a place the reader missed is not a place that left.
  // On the list for this purpose: every row the list names, those the
  // reading took for not a place to go included. The reader's answer to
  // that is a judgement, and one night in two it left out a pretzel shop
  // the guide has (the list exam, Dec 26): a place the list still names
  // hasn't left it, whatever the reader makes of it.
  const named = [...read.places, ...(read.namedNotToGo ?? []).map((name) => ({ name }))]
  const standing = places ? { says: [], agree: [], gone: [] } : listStanding(who, named, guide.rows, guide.categories)
  const sure = read.whole && read.notOnPage === 0
  const held = sure && tooManyGone(standing.says.length, standing.gone.length)
  // One whose own page on the list is still linked from it hasn't left.
  const linked = stillLinked(guide.rows, page.body, page.url ?? url)
  const gone: ListGone<ResourceRow>[] = sure && !held ? standing.gone.filter((g) => !linked.has(g.listing.id) && !refusedChange(g.listing, g.details, refused, true)) : []
  const before = new Set(guide.earlier.map((e) => listGoneFiled(e.payload)?.key).filter(Boolean))
  const by = { name: listWatchName(who) }
  let goneFiled = 0
  for (const f of gone) {
    if (before.has(f.key)) continue
    const l = f.listing
    const note = listGoneNote(f, who, url)
    const payload = {
      category: l.category,
      name: l.name,
      anchorId: l.anchor_id,
      distance: l.distance,
      address: l.address ?? '',
      phone: l.phone ?? '',
      details: f.details,
      source: { readBy: 'ai', from: `${who}’s list`, named: who, note },
      listGone: { list: url, key: f.key },
    } as unknown as ResourceSubmission
    await reach.fileGone(community, f, payload, note, by)
    goneFiled++
  }

  // ── Places the list names that don't say its certifier ─────────────────
  // Every name of the list found in the page's own words, as above; it
  // needn't be whole: a place named is named.
  const adds = !places && read.notOnPage === 0 && !bare ? listAdds(who, read.places, guide.rows, guide.categories, guide.ownLists ?? []).filter((x) => !refusedChange(x.listing, x.details, refused)) : []
  let addsFiled = 0
  for (const a of adds) {
    if (before.has(a.key)) continue
    const l = a.listing
    const note = listAddNote(a, who, url)
    const payload = {
      category: l.category,
      name: l.name,
      anchorId: l.anchor_id,
      distance: l.distance,
      address: l.address ?? '',
      phone: l.phone ?? '',
      details: a.details,
      source: { readBy: 'ai', from: `${who}’s list`, named: who, note },
      listGone: { list: url, key: a.key },
    } as unknown as ResourceSubmission
    await reach.fileGone(community, { listing: l, details: a.details, cert: a.cert, left: [], key: a.key }, payload, note, by)
    addsFiled++
  }

  // ── A guide place that has left a list of places ───────────────────────
  // Compared with the list as it was last read, since a shul doesn't say
  // which directory it is in (placeListWatch.ts, rowsGone). Half the list
  // gone at once is the page changed, and nothing is said.
  const asPlace = (r: ResourceRow) => ({ name: r.name, address: r.address, phone: r.phone, details: r.details as Record<string, unknown> })
  const onList = places ? guide.rows.filter((r) => r.status === 'approved' && knownByName(asPlace(r), read.places)) : []
  const earlierRows = (places && watch.lastCheck?.list?.named) || []
  const rowsOff = places && sure ? rowsGone(read.places, earlierRows, text) : []
  const offHeld = tooManyGone(earlierRows.length, rowsOff.length)
  const off = offHeld ? [] : guide.rows.filter((r) => r.status === 'approved' && !linked.has(r.id) && knownByName(asPlace(r), rowsOff) && !onList.includes(r) && !refused.some((x) => x.operation === 'delete' && x.targetId === r.id))
  let offFiled = 0
  for (const r of off) {
    const key = `off:${r.id}`
    if (before.has(key)) continue
    const note = leftListNote(who, url)
    await reach.fileOff(community, r.id, note, { source: { readBy: 'ai', from: `${who}’s list`, named: who, note }, listGone: { list: url, key } }, by)
    offFiled++
  }

  await reach.confirm(community, [...new Set([...standing.agree, ...standing.says.filter((l) => linked.has(l.id)).map((l) => l.id)])], who)

  const filed = count.drafted + goneFiled + addsFiled + offFiled
  const differences = [
    ...gone.map((f) => listDifference(f.listing.name, `Says ${f.cert}, no longer on the list`, before.has(f.key) ? 'before' : 'now')),
    ...off.map((r) => listDifference(r.name, 'No longer on the list', before.has(`off:${r.id}`) ? 'before' : 'now')),
    ...adds.map((x) => listDifference(x.listing.name, x.only === 'type' ? (x.was?.length ? `The list says ${x.type}, the guide says ${x.was.join(', ')}` : `The list says ${x.type}, and the guide doesn’t say`) : `On the list, and doesn’t say ${x.cert}`, before.has(x.key) ? 'before' : 'now')),
    ...(count.drafted ? [`${count.drafted} new ${count.drafted === 1 ? 'place' : 'places'} on the list, sent to To do`] : []),
    ...(amended ? [`${amended} waiting in To do ${amended === 1 ? 'is' : 'are'} on the list: its certifier put on ${amended === 1 ? 'it' : 'them'}`] : []),
  ]
  const note = held || offHeld
    ? 'Most of its places looked gone at once, so the page may have changed: none is said to have left.'
    : !sure
      ? 'Not the whole list could be read, so no place is said to have left it.'
      : unasked
        ? 'Google wasn’t asked, so its new places weren’t looked up.'
        : notReached
          ? `${notReached} new ${notReached === 1 ? 'place waits' : 'places wait'} for the next reading.`
        : undefined
  // Rule 1 (listRules.ts): every row read is in the guide, set aside for a
  // reason, waiting its turn, or ended somewhere above. Asked of the rows as
  // they were read, not of what the steps between made of them.
  const accounted: Row[] = [
    ...read.places.filter((p) => !lacking.some((l) => l.name === p.name && l.address === p.address)),
    ...lacking.slice(tonight.length),
    ...(unasked ? tonight : (count.met ?? [])),
    ...[...(read.leftOutNames ?? []), ...(read.namedNotToGo ?? []), ...(read.lapsed ?? [])].map((name) => ({ name })),
  ]
  const lost = unaccounted(read.rows ?? read.places, accounted).map((r) => (r.address ? `${r.name}, ${r.address}` : r.name))
  if (lost.length) reach.reportLost(community, url, lost)
  // What the list names and no draft was made for, by name: a list of 44
  // gave 31 drafts and nothing said which rows were missing (Washington,
  // Dec 26). One the guide has is not missing.
  // Two readings can write one row's name two ways ("PopUp Bagels", "PopUp
  // Bagels (11th Ave location only)"): one found is found (Nashville).
  const missed = new Set(count.notFoundNames ?? [])
  const met = tonight.filter((p) => !missed.has(p.name) && !(count.notReachedNames ?? []).includes(p.name))
  const notFound = read.places.filter((p) => missed.has(p.name) && !met.some((m) => sameRow(p, m))).filter((p, i, all) => all.findIndex((q) => sameRow(p, q)) === i).map((p) => p.name)
  // One the other reading kept is among the list's places, and drafted
  // with the question: not left out.
  const kept = new Set(read.places.map((p) => p.name.trim().toLowerCase()))
  const leftOut = (read.namedNotToGo ?? []).filter((name) => !kept.has(name.trim().toLowerCase()) && !knownByName({ name }, names))
  // A chain's branch left out while another is kept: said with its address,
  // since the name alone is among the places (St. Louis, Dec 31).
  const branches = (read.notToGoRows ?? []).filter((r) => r.address && kept.has(r.name.trim().toLowerCase()) && !read.places.some((p) => sameRow(p, r))).map((r) => `${r.name}, ${r.address}`)
  const notToGo = [...leftOut, ...branches]
  const counted = listCheck({ entries: read.places.length, matching: places ? onList.length : standing.agree.length, findings: gone.length + off.length + adds.length + count.drafted, filed, differences })
  // The places it read, kept on the watch (WatchCheck.listRead) for what
  // asks whether a place is on this list between readings: a place's
  // Kosher box in Places, and Add (Dec 30; until then only the three
  // readers written by hand kept theirs).
  const listRead: KeptRead = { updated: null, entries: read.places.map(keptPlace) }
  const check = { ...counted, list: { ...counted.list!, ...(places ? { named: keptRows(read.places, earlierRows, offHeld ? [] : rowsOff) } : {}), ...(noPage.length ? { noPage: noPage.map((p) => p.name) } : {}), ...(count.tooFarNames?.length ? { tooFar: count.tooFarNames } : {}), ...(notFound.length ? { notFound } : {}), ...(notToGo.length ? { notToGo } : {}), ...(notLooked.length ? { notLooked } : {}), ...(read.lapsed?.length ? { lapsed: read.lapsed } : {}), ...(count.together?.length ? { together: count.together } : {}), ...(lost.length ? { lost } : {}) }, from: 'page' as const, ...(note ? { note } : {}), ...(places ? {} : { listRead }) }
  // New places left for another night: no fingerprint, so it's read again.
  if (notReached) return { ok: true, filed, check }
  // Not whole: read once more, then left until its words change.
  return { ok: true, filed, check, pageHash: sure || last === partHash(hash) ? hash : partHash(hash) }
}
