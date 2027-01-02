import { hasBikurCholim, sectionedBikurCholimOf, type CategoryConfig } from './categories'
import { listCategoriesUncached } from './categoryStore'
import { kosherLinks, mikvahLinks, showsAShul, streetByMikvah } from './cityLinks'
import { askShulNets, certifierSites, cityAt, inReach, mikvahOrgNear, shulLeads, type City } from './cityNets'
import { listsToTry, MAX_TRIES, toDo, type Ended, type Finding, type FoundList, type FoundMikvah, type FoundShul, type SetupMark } from './citySetup'
import { claimFinding, saveFinding } from './citySetupStore'
import { ensureReadyPage } from './communityPages'
import { readCommunity, type Community } from './communityStore'
import { fetchPlaceSync } from './googlePlaces'
import { agencyNamed, listLinksOn } from './kosherAgencies'
import { htmlToText } from './menuReader'
import { draftFieldsOf, kindOfPage } from './placeDraft'
import { pageGivesAddress } from './placeDraftGiven'
import { fillDraftUnread, knownPlace } from './placeDraftParts'
import { withPhoto } from './draftPhoto'
import { draftReach, fillDraft, findGiven, type DraftReach, type DraftSubmission, type FoundPlace, type KnownPlace } from './placeDraftRun'
import { samePlace } from './placeIdentity'
import { keepPlaceList } from './placeListAdd'
import { refuahToSuggest } from './refuahMatch'
import { readRefuahNear } from './refuahRun'
import { suggestRefuahHospitals } from './refuahSuggestRun'
import { listResourcesForAdmin } from './resourceStore'
import { reportServerError } from './serverError'
import { listPendingSubmissions, submitListingCreate } from './submissionStore'
import { formatPhone } from './validation'
import { runAndRecord } from './watchRunner'
import { listWatches } from './watchStore'

// ── A new community's places, found from its city alone ───────────────────
// (docs/design.md, step 4.) What was measured by hand on Austin, Omaha and
// Providence (scripts/trial/*Finder.mts), run by the site itself when a
// community is made:
//   1. leads: its shuls, from Google and the directories (cityNets.ts);
//   2. shuls: each one's own site read, as a shul given to Add is, and what
//      it links as kosher or as a mikvah kept;
//   3. lists: those kosher pages, and the certifiers' Google has: each that
//      is a list of places is kept and read, as one given to Add is;
//   4. mikvahs: mikvah.org's, and those the shuls' sites give;
//   5. hospitals: Refuah's.
// Every place is a waiting draft with a mark, for Add places (citySetup.ts).
// Nothing goes on the guide from here. Takes longer than one call may run,
// so each call does a stretch and says whether there is more. Server-only.

/** A stretch has this long, all told: a function's five minutes less some. */
export const STRETCH_MS = 290_000
/** Nothing new is started this long into a stretch, and one place gets this
 *  long, so the last one started ends inside it. */
const START_UNTIL_MS = 150_000
const ONE_MS = 110_000
/** One cut off is given a second turn, at a stretch's start with few others
 *  beside it, and this long. */
const AGAIN_MS = 220_000
const AGAIN_UNTIL_MS = 60_000
/** A list takes most of a stretch, so it is started only near its beginning. */
const LIST_START_UNTIL_MS = 25_000
/** Sites read at once: more, and they start to turn us away (Dec 31). */
const AT_ONCE = 3
/** Certifiers' lists kept, at most. */
const MOST_LISTS = 5

type Known = KnownPlace & { category?: string }
type Where = { community: Community; categories: CategoryConfig[]; listed: Known[]; waiting: Known[] }

async function whereNow(slug: string): Promise<Where> {
  const [community, categories, rows, pending] = await Promise.all([readCommunity(slug), listCategoriesUncached(slug), listResourcesForAdmin(slug), listPendingSubmissions(slug)])
  const byId = new Map(categories.map((c) => [c.id, c]))
  return {
    community,
    categories,
    listed: rows.map((r) => ({ ...knownPlace(r.id, r.name, r.details as Record<string, unknown>, byId.get(r.category), { address: r.address, phone: r.phone }), category: r.category })),
    waiting: pending
      .filter((s) => s.operation === 'create' && s.target_type === 'listing')
      .map((s) => {
        const p = s.payload as { name?: string; category?: string; address?: string; phone?: string; details?: Record<string, unknown> }
        return { ...knownPlace(s.id, p.name ?? '', p.details, byId.get(p.category ?? ''), { address: p.address, phone: p.phone }), category: p.category }
      }),
  }
}

const file = async (slug: string, draft: DraftSubmission, mark: SetupMark) => submitListingCreate(slug, { ...(await withPhoto(slug, draft)), setup: mark } as DraftSubmission)
const websiteOf = async (placeId: string) => (await fetchPlaceSync(placeId))?.website ?? null

/** Several done at once, each saved as it ends, none started late. */
async function eachOf<T extends { ended?: Ended; tries?: number }>(all: T[], started: number, save: () => Promise<void>, one: (x: T) => Promise<Ended | null>): Promise<void> {
  // Those having their second turn first: it is long, so only one started at
  // the beginning ends inside the stretch.
  const queue = toDo(all).sort((a, b) => (b.tries ?? 0) - (a.tries ?? 0))
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let x = queue.shift(); x; x = queue.shift()) {
        // A second turn is a long one, so it waits for the next stretch.
        if (Date.now() - started > (x.tries ? AGAIN_UNTIL_MS : START_UNTIL_MS)) continue
        // Saved before it's tried: what a call is cut off on is counted.
        x.tries = (x.tries ?? 0) + 1
        await save()
        try {
          x.ended = (await one(x)) ?? undefined
        } catch (err) {
          reportServerError('[city-finder] one place failed:', err)
          if (x.tries >= MAX_TRIES) x.ended = 'failed'
        }
        await save()
      }
    }),
  )
}

/** A draft filled in the time one place gets; null when that ran out. */
async function fill(found: FoundPlace, where: Where, reach: DraftReach, ms = ONE_MS): Promise<DraftSubmission | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), ms)))
  return Promise.race([fillDraft(found, { community: where.community }, reach), late]).finally(() => clearTimeout(timer))
}

// ── 2. A shul ──────────────────────────────────────────────────────────────

/** The draft with the finder's own question first, for one it can't show is
 *  a shul or what it does: it starts unticked in Add places, so nobody adds
 *  it unseen, and nobody is left wondering where it is (Dec 31: the
 *  largest congregation in Indianapolis turns readers away). */
const asking = (d: DraftSubmission, why: string): DraftSubmission => ({ ...d, draft: { ...d.draft, look: [{ key: 'website', label: 'Website', why, kind: 'doubt' }, ...d.draft.look.filter((l) => l.key !== 'website')] } })

export async function draftShul(s: FoundShul, where: Where, category: CategoryConfig, reach: DraftReach, filing: (d: DraftSubmission, ask?: boolean) => Promise<unknown>): Promise<Ended | null> {
  const place = s.placeId ? await reach.place(s.placeId) : null
  if (place?.businessStatus === 'CLOSED_PERMANENTLY') return 'not-found'
  const website = place?.website ?? s.website
  if (!website && !s.vouched) return 'no-site'
  const home = website ? await reach.open(website).catch(() => null) : null
  if (home) {
    s.kosher = kosherLinks(home.body, home.url).slice(0, 4).map((l) => l.url)
    s.mikvah = mikvahLinks(home.body, home.url).slice(0, 2).map((l) => l.url)
  }
  let found: FoundPlace
  if (place) {
    const mine = { name: place.name ?? s.name, address: place.address, phone: place.phone, website, placeId: s.placeId }
    if ([...where.listed, ...where.waiting].some((k) => samePlace(mine, k))) return 'listed'
    found = { given: s.name, how: 'name', kind: 'shul', category, name: mine.name, address: place.address ?? s.address, phone: place.phone ? formatPhone(place.phone) : '', website, place, home }
  } else {
    // A directory's, with no place of Google's: found by its website, as
    // one given to Add is.
    const got = await findGiven(website || `${s.name}, ${s.address}`, { community: where.community, categories: where.categories, listed: where.listed, waiting: where.waiting, page: category.id, onePlace: true }, reach)
    if (!got.ok) return got.why === 'listed' || got.why === 'waiting' ? 'listed' : got.why === 'wont-open' ? 'no-page' : 'not-found'
    // A site's own title is often a slogan; the directory has its name.
    found = got.found.place ? got.found : { ...got.found, name: s.name, address: got.found.address || s.address }
  }
  // Beside others being read now, filed before this one is.
  const now: KnownPlace = { id: `now:${s.name}`, name: found.name, address: found.address, website: found.website, placeId: s.placeId ?? null }
  where.waiting.push(now)
  // Its site never opened and no directory speaks for it (Google's word
  // alone), or it has none.
  const why = !found.website ? 'No website found for it' : !home && !s.vouched ? 'Its website didn’t open, so nothing on it was read' : null
  if (why) {
    await filing(asking(await fillDraftUnread(found, where.community, reach), why), true)
    return 'drafted'
  }
  const again = (s.tries ?? 0) < MAX_TRIES
  const read = await fill(found, where, reach, again ? ONE_MS : AGAIN_MS)
  if (!read && again) {
    where.waiting.splice(where.waiting.indexOf(now), 1)
    return null
  }
  const draft = read ?? (await fillDraftUnread(found, where.community, reach))
  // The gate (Dec 22, changed Dec 31): its own site gives davening times,
  // or it posts none and a directory or its own site shows it is a shul.
  const times = draftFieldsOf(category).minyanim
  const some = (key: string) => Array.isArray(draft.details[key]) && (draft.details[key] as unknown[]).length > 0
  const has = !!times && (some(times.key) || some(`${times.key}_schedules`))
  if (!has && !s.vouched && !showsAShul(home ? htmlToText(home.body) : '')) return 'not-shown'
  await filing(draft)
  return 'drafted'
}

// ── 3. A certifier's list ──────────────────────────────────────────────────

/** Whether a page's own words are about here: a certifier across the
 *  country is linked from shuls everywhere, and its list isn't this city's. */
export function saysHere(text: string, city: Pick<City, 'state' | 'stateName'>, region: string): boolean {
  const words = [region, city.stateName].filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return (words.length > 0 && new RegExp(`\\b(?:${words.join('|')})\\b`, 'i').test(text)) || (!!city.state && new RegExp(`\\b${city.state}\\s+\\d{5}\\b`).test(text))
}

async function readList(l: FoundList, finding: Finding, slug: string, changed: () => Promise<void>): Promise<Ended | 'more'> {
  const city = finding.city!
  /** Each of its places, but one out of the city's reach. */
  const finder = (who: string) => ({
    fileNew: async (community: string, draft: DraftSubmission) => {
      const at = draft.address?.trim()
      if (at && (await inReach(city, at).catch(() => null)) === false) return
      await file(community, draft, { from: who, list: l.url })
    },
  })
  const kept = l.who ? (await listWatches(slug)).watches.find((w) => w.url === l.url && w.active) : undefined
  if (kept) {
    const { outcome } = await runAndRecord(kept, undefined, undefined, { full: true, finder: finder(l.who!) })
    return outcome.ok && !outcome.pageHash && !!outcome.filed ? 'more' : 'drafted'
  }
  const where = await whereNow(slug)
  const reach = draftReach(process.env.OPENAI_API_KEY!, where.community)
  try {
    const got = await findGiven(l.url, { community: where.community, categories: where.categories, listed: where.listed, waiting: where.waiting }, reach)
    // A certifier's list is what is looked for here.
    if (got.ok || got.why !== 'list' || got.of !== 'kosher') return 'not-a-list'
    if (!saysHere(htmlToText(got.home.body), city, where.community.region)) return 'elsewhere'
    if (finding.lists.some((o) => o !== l && o.url === got.home.url && o.who)) return 'listed'
    const known = agencyNamed(`${got.name} ${got.home.url}`)?.agency
    l.url = got.home.url
    l.who = known ?? got.name
    await saveFinding(slug, finding)
    const read = await keepPlaceList(slug, { url: l.url, who: l.who, certifier: !!known || !got.unsaid, of: 'kosher' }, { categories: where.categories, changed, finder: finder(l.who) })
    if (!read) return 'not-a-list'
    return read.outcome.ok && !read.outcome.pageHash && !!read.outcome.filed ? 'more' : 'drafted'
  } finally {
    await reach.close?.().catch(() => {})
  }
}

// ── 4. A mikvah ────────────────────────────────────────────────────────────

/** mikvah.org's mikvahs with what the shuls' own sites say of them: a page
 *  that gives one's address is its website, and an address no other has is
 *  one more. The shul's page is the source; mikvah.org had Omaha's street
 *  number wrong (Dec 31). */
export function joinMikvahs(org: readonly FoundMikvah[], pages: readonly { url: string; shul: string; text: string; town: string }[]): FoundMikvah[] {
  const all = org.map((m) => ({ ...m }))
  for (const p of pages) {
    const same = all.find((m) => pageGivesAddress(p.text, m.address))
    if (same) {
      same.website ??= p.url
      continue
    }
    const street = streetByMikvah(p.text)
    if (!street || all.some((m) => m.address.startsWith(street))) continue
    all.push({ name: `${p.shul} Mikvah`, address: [street, p.town].filter(Boolean).join(', '), website: p.url, url: p.url })
  }
  return all
}

/** Many a mikvah is inside a shul, with its address and its website: only
 *  another mikvah is taken for it, and Google's shul there isn't it (Dec 31:
 *  Beth Sholom of Memphis's was found, taken for Beth Sholom, and never
 *  shown). */
export async function draftMikvah(m: FoundMikvah, where: Where, category: CategoryConfig, reach: DraftReach, filing: (d: DraftSubmission) => Promise<unknown>): Promise<Ended> {
  const mikvahs = (all: Known[]) => all.filter((k) => k.category === category.id)
  const asked = await findGiven(`${m.name}, ${m.address}`, { community: where.community, categories: where.categories, listed: mikvahs(where.listed), waiting: mikvahs(where.waiting), page: category.id, onePlace: true, row: { name: m.name, address: m.address } }, reach)
  const got: typeof asked = asked.ok && !/mikv/i.test(asked.found.name) ? { ok: false, why: 'not-found' } : asked
  if (!got.ok && got.why !== 'not-found') return got.why === 'listed' || got.why === 'waiting' ? 'listed' : 'not-found'
  // Its own site, or the site of the shul it is in, says it is one; one with
  // neither waits for a person.
  const website = (got.ok ? got.found.website : null) ?? m.website
  if (!website) return 'no-site'
  const base: FoundPlace = got.ok ? got.found : { given: m.name, how: 'name', kind: 'mikvah', category, name: m.name, address: m.address, phone: '', website, place: null, home: null }
  where.waiting.push({ id: `now:${m.name}`, name: base.name, address: base.address, website, placeId: base.place?.placeId ?? null, category: category.id })
  const found = { ...base, website, home: base.website === website ? base.home : null }
  await filing((await fill(found, where, reach)) ?? (await fillDraftUnread(found, where.community, reach)))
  return 'drafted'
}

// ── A stretch ──────────────────────────────────────────────────────────────

/** Works on a community's finding until its time is up or it is through.
 *  `more`: another stretch is wanted. */
export async function findStretch(slug: string, started: number, changed: () => Promise<void>): Promise<{ more: boolean; step: Finding['step'] | null }> {
  const finding = await claimFinding(slug, STRETCH_MS + 20_000)
  if (!finding) return { more: false, step: null }
  // Saves one after another, so an older copy never lands last.
  let saving: Promise<unknown> = Promise.resolve()
  const save = () => (saving = saving.catch(() => {}).then(() => saveFinding(slug, finding))) as Promise<void>
  const early = () => Date.now() - started < START_UNTIL_MS
  try {
    if (finding.step === 'leads') {
      const where = await readCommunity(slug)
      const city = (finding.city = await cityAt(where.mapCenter))
      const { records, failed } = await askShulNets(city)
      const { shuls, noSite } = await shulLeads(records, websiteOf)
      Object.assign(finding, { shuls, noSite, failed, step: 'shuls' satisfies Finding['step'] })
      if (failed.length) reportServerError('[city-finder] couldn’t ask for a city’s shuls:', new Error(`${slug}: ${failed.join('; ')}`))
      await save()
    }
    const city = finding.city!

    if (finding.step === 'shuls' && early()) {
      const where = await whereNow(slug)
      const category = where.categories.find((c) => c.active !== false && kindOfPage(c) === 'shul')
      if (category) {
        const reach = draftReach(process.env.OPENAI_API_KEY!, where.community)
        // The slow search is left out: what is here has a website.
        delete reach.findSite
        try {
          await eachOf(finding.shuls, started, save, (s) => draftShul(s, where, category, reach, (d, ask) => file(slug, d, ask ? { ask } : {})))
        } finally {
          await reach.close?.().catch(() => {})
        }
      }
      if (!category || !toDo(finding.shuls).length) {
        const certifiers = await certifierSites(where.community.region, city, websiteOf).catch((err) => (finding.failed.push(`certifiers: ${err instanceof Error ? err.message : err}`), []))
        const open = draftReach(process.env.OPENAI_API_KEY!, where.community)
        try {
          const withLists = await Promise.all(
            certifiers.slice(0, 6).map(async (c) => {
              const p = await open.open(c.website).catch(() => null)
              return { name: c.name, urls: [c.website, ...(p ? listLinksOn(p.body, p.url).slice(0, 3) : [])] }
            }),
          )
          finding.lists = where.categories.some((c) => c.active !== false && kindOfPage(c) === 'food') ? listsToTry(finding.shuls, withLists) : []
        } finally {
          await open.close?.().catch(() => {})
        }
        finding.step = 'lists'
        await save()
      }
    }

    while (finding.step === 'lists') {
      const l = finding.lists.filter((x) => x.who && x.ended === 'drafted').length >= MOST_LISTS ? undefined : toDo(finding.lists)[0]
      if (!l) {
        finding.step = 'mikvahs'
        await save()
        break
      }
      if (Date.now() - started > LIST_START_UNTIL_MS) return { more: true, step: finding.step }
      l.tries = (l.tries ?? 0) + 1
      await save()
      const ended = await readList(l, finding, slug, changed)
      // Not all of it yet: read again next time, however many times it takes.
      if (ended === 'more') l.tries = 0
      else l.ended = ended
      await save()
    }

    if (finding.step === 'mikvahs' && early()) {
      const where = await whereNow(slug)
      const category = where.categories.find((c) => c.active !== false && kindOfPage(c) === 'mikvah')
      if (category) {
        const reach = draftReach(process.env.OPENAI_API_KEY!, where.community)
        delete reach.findSite
        try {
          if (!finding.mikvahs.length) {
            const org = await mikvahOrgNear(city, (url) => reach.open(url)).catch((err) => (finding.failed.push(`mikvah.org: ${err instanceof Error ? err.message : err}`), []))
            const said = finding.shuls.flatMap((s) => (s.mikvah ?? []).map((url) => ({ url, shul: s.name })))
            const pages = await Promise.all(
              [...new Map(said.map((x) => [x.url, x])).values()].slice(0, 12).map(async (x) => {
                const p = await reach.open(x.url).catch(() => null)
                return p ? { ...x, text: htmlToText(p.body), town: `${where.community.region}, ${city.state}` } : null
              }),
            )
            finding.mikvahs = joinMikvahs(org, pages.filter((p) => !!p))
            await save()
          }
          await eachOf(finding.mikvahs, started, save, (m) => draftMikvah(m, where, category, reach, (d) => file(slug, d, {})))
        } finally {
          await reach.close?.().catch(() => {})
        }
      }
      if (!category || !toDo(finding.mikvahs).length) {
        finding.step = 'hospitals'
        await save()
      }
    }

    if (finding.step === 'hospitals' && early()) {
      const { mapCenter } = await readCommunity(slug)
      const near = await readRefuahNear([mapCenter])
      if ('error' in near) finding.failed.push(`Refuah: ${near.error}`)
      // The category comes with them: the starter pack has none, and one with
      // no hospital in it reads as a site half made.
      else if (refuahToSuggest(near, [], mapCenter).length && (await ensureReadyPage(slug, (c) => hasBikurCholim(c) && !!sectionedBikurCholimOf(c)))) {
        await changed()
        const got = await suggestRefuahHospitals(slug, { most: 40, setup: true })
        if (got.ok) finding.hospitals = got.suggested.length
        else finding.failed.push(`Refuah: ${got.error}`)
      }
      finding.step = 'done'
    }
    return { more: finding.step !== 'done', step: finding.step }
  } finally {
    await saving.catch(() => {})
    await saveFinding(slug, finding, { free: true })
  }
}

