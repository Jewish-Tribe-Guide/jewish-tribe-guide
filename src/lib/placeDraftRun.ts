import type { CategoryConfig, CategoryField } from './categories'
import { typeChoices } from './placeListWatch'
import { isCategorySyncEligible } from './categories'
import type { Community } from './communityStore'
import { haversineMiles } from './geo'
import { fetchPlaceSync, namesOverlap, searchPlaces, type FoundOnGoogle, type PlaceSync } from './googlePlaces'
import { websiteKeyOf } from './googleJob'
import { hoursSections } from './hoursSections'
import { agencyNamed, listLinksOn } from './kosherAgencies'
import { findLogo } from './logoFinder'
import { fetchPublic, htmlToText, type Trouble } from './menuReader'
import { readMovementAgreed, type MovementAsk, type MovementRead } from './movementRead'
import { sellsFoodByGoogle, draftCategory, draftFieldsOf, draftLook, kindOfPage, type DraftKind, type DraftLook, type DraftSource, type PlaceDraft } from './placeDraft'
import { pageTitle, addressOnPage, agencyChoice, FOOD_ABOUT_LINKS, isCalendarAddress, linkedPages, listNames, mapsName, nameCarries, outLinks, ownWords, pageGivesAddress, readGiven, sameSite, SHUL_ABOUT_LINKS, siteName, carriesAt } from './placeDraftGiven'
import { listPlacesAbout, looksLikeList } from './placeListRead'
import { readListOf, readListPages, type ListOf } from './listOf'
import type { ListedPlace } from './placeListRead'
import { pageLinks, readListOwner, readPageIs, type PageIs, type PageLink } from './pageIsList'
import { hostOf, samePlace, type PlaceKeys } from './placeIdentity'
import { schedulesKey } from './schedules'
import { readPageNow, type ReadNowAnswer, type ReadNowDraft } from './readNow'
import { pageRenderer } from './renderPage'
import { SUGGEST_MILES } from './refuahMatch'
import { saysMessianic } from './saysMessianic'
import { readShort, type ShortAsk, type ShortRead } from './shortDescription'
import type { SubmissionSource } from './submissionSource'
import { supervisionSaid } from './supervisionSaid'
import { formatPhone } from './validation'
import { findOwnSite } from './webFind'
import { WATCH_FETCH_HEADERS } from './websiteWatch'
import type { ResourceSubmission } from '@/types'

// ── A draft listing, found and filled (Dec 24; placeDraft.ts) ─────────────
// Two steps, so the admin hears at once whether the place was found and
// never waits on the reading: findGiven (Google, a second or two) and
// fillDraft (the place's own site and the AI readers, a minute or two).
// Every reader is one the watches or the trials already use: Google's
// place (googlePlaces.ts), a shul's times and a mikvah's hours
// (readNow.ts), a shul's movement (movementRead.ts), a food place's
// description and Meat/Dairy (shortDescription.ts), who certifies it in
// its own words (supervisionSaid.ts) and whether that agency's list names
// it (kosherAgencies.ts), a logo (logoFinder.ts). Nothing here saves
// anything: the route files what fillDraft returns, for a person to
// approve. Server-only.

type Page = { url: string; body: string }
type Place = PlaceSync & { placeId: string }

/** How it reaches Google, the web and the AI, for tests. */
export type DraftReach = {
  search: (query: string) => Promise<FoundOnGoogle[] | null>
  place: (placeId: string) => Promise<Place | null>
  /** A page, drawn in a browser when it turns a plain request away. */
  open: (url: string) => Promise<Page | null>
  /** What a page is, when its own words don't show a list by the count
   *  of their addresses (pageIsList.ts): a list, a page that links to its
   *  list, or one place. Without it, one place, as before Dec 25. */
  pageIs?: (text: string, links: readonly PageLink[]) => Promise<PageIs>
  /** Whose list a page is, in its own words, or null (pageIsList.ts). */
  listOwner?: (text: string) => Promise<string | null>
  /** What a list is of: kosher food, or places (listOf.ts). Without it, a
   *  certifier's, as every list was taken for before Jan 2. */
  listOf?: (words: string) => Promise<ListOf | null>
  /** Which of the guide's pages each place of a list of places is for. */
  listPages?: (title: string, places: readonly ListedPlace[], pages: readonly CategoryConfig[]) => Promise<(string | null)[]>
  /** A short link's long one. */
  follow: (url: string) => Promise<string>
  /** The place's own website, from a web search for its name (webFind.ts):
   *  for a place Google Maps hasn't got, or has with no website. Left out,
   *  nothing searches the web. */
  findSite?: (name: string, near: string) => Promise<string | null>
  readPages: (category: CategoryConfig, draft: ReadNowDraft) => Promise<ReadNowAnswer>
  movement: (ask: MovementAsk) => Promise<MovementRead>
  short: (ask: ShortAsk) => Promise<ShortRead>
  close?: () => Promise<void>
}

export type FoundPlace = {
  given: string
  how: 'website' | 'maps' | 'name'
  kind: DraftKind
  category: CategoryConfig
  name: string
  address: string
  phone: string
  website: string | null
  place: Place | null
  /** Its home page, when finding it opened it. */
  home: Page | null
  /** Found by a web search for its name, and not on Google Maps: its
   *  address is its own site's. */
  fromItsSite?: boolean
  /** The list it was read off, when it came from one: whose list, where,
   *  and what the list's own words say it is. A certifier's list naming a
   *  place is the certifier saying so. */
  fromList?: { /** Its certifier by the list, or '' when the list names none. */ who: string; url: string; /** A list of places and not a certifier's (listOf.ts): whose it is. Being on it says nothing of a place's kashrus. */ list?: string; /** Each of Meat, Dairy and Parve its list says it is. */ foodTypes?: string[]; /** The institution whose own dining hall or café the list shows this to be. */ host?: string; /** Two readings of the list disagreed on whether it's somewhere to go. */ toGoUnsure?: boolean; /** The list's own address and phone for it, as its page writes them. */ address?: string; phone?: string; /** What the list says isn't certified there, in its page's own words (listCaveat). */ notCertified?: string; /** The same, where it isn't sure the words are this place's (listCaveatToAsk). */ notCertifiedAsk?: string; /** Google's place was taken on the list's name for it alone: what to ask. */ nameAlone?: string; /** The list's own entry for it, copied from its page (listEntry). */ entry?: string; /** What the list says of its kosher status, as the reader put it in few words. */ status?: string }
}

/** A place the guide has, or one waiting in To do. */
/** A place the guide has or has waiting, with what tells it from another
 *  (placeIdentity.ts). */
export type KnownPlace = { id: string; name: string; placeId?: string | null; website?: string | null; address?: string | null; phone?: string | null; details?: Record<string, unknown> | null }

export type FindAnswer =
  | { ok: true; found: FoundPlace }
  | { ok: false; why: 'empty' | 'not-found' | 'maps-link' | 'wont-open' | 'closed' | 'cant-ask'; name?: string }
  | { ok: false; why: 'listed' | 'waiting'; name: string; id: string; /** Google's place it was found to be. */ placeId?: string }
  /** What it is couldn't be told: the admin says which page. */
  | { ok: false; why: 'which-page'; name: string }
  /** Off a list of places: it's there, past where the guide reaches. */
  | { ok: false; why: 'too-far'; name: string }
  /** Not one place: a calendar of events, or a list of places (its page,
   *  opened, for its reader). The one box takes all three (the user, Dec
   *  24: "isn't it all just adding one link?"). */
  | { ok: false; why: 'calendar'; url: string }
  | { ok: false; why: 'list'; name: string; home: Page; /** A list of kosher food or of places (listOf.ts). */ of: ListOf; /** The page was read and doesn't say whose list it is: the name is only its heading, never a certifier's. */ unsaid?: true }

const near = (c: Pick<Community, 'region' | 'mapCenterLabel'>) => c.mapCenterLabel ?? c.region

/** A website's page as a list of places, or null: the page itself, or
 *  the page it links to its list on. `file`: the list is a file. By the
 *  count of its addresses first, which costs nothing (looksLikeList);
 *  then by the reader, checked (pageIsList.ts). A linked page is a list
 *  only when it reads as one itself. */
async function listOn(home: Page, reach: Pick<DraftReach, 'open' | 'pageIs'>): Promise<{ page: Page } | { file: true } | null> {
  const text = htmlToText(home.body)
  if (looksLikeList(text)) return { page: home }
  if (!reach.pageIs) return null
  const is = await reach.pageIs(text, pageLinks(home.body, home.url)).catch((): PageIs => ({ kind: 'place' }))
  if (is.kind === 'list') return { page: home }
  if (is.kind !== 'links') return null
  if (is.file) return { file: true }
  const linked = await reach.open(is.url).catch(() => null)
  if (!linked) return null
  const words = htmlToText(linked.body)
  if (looksLikeList(words)) return { page: linked }
  return (await reach.pageIs(words, []).catch((): PageIs => ({ kind: 'place' }))).kind === 'list' ? { page: linked } : null
}

/** What a list is of, asked twice at most: unanswered, nothing is added,
 *  since a certifier's list taken for another loses every certificate on
 *  it, and another taken for a certifier's makes up one for each. */
async function whatOf(words: string, reach: Pick<DraftReach, 'listOf'>): Promise<ListOf> {
  if (!reach.listOf) return 'kosher'
  const is = (await reach.listOf(words).catch(() => null)) ?? (await reach.listOf(words))
  if (!is) throw new Error('Couldn’t tell what this list is of')
  return is
}

/** The address to keep for a page: where it ended up, unless that is the
 *  same site with the page's own path gone from it. */
export function keptAddress(asked: string, opened: string): string {
  try {
    const [a, o] = [new URL(asked), new URL(opened)]
    const path = a.pathname.replace(/\/+$/, '')
    const sameSite = a.hostname.replace(/^www\./, '') === o.hostname.replace(/^www\./, '')
    return sameSite && path.length > 1 && !o.pathname.toLowerCase().includes(path.toLowerCase()) ? asked : opened
  } catch {
    return opened
  }
}

/** What a thing given would be taken for, said before it's sent (Add's
 *  green line, board M2, Dec 24): a place, a list of places with about
 *  how many, or a calendar. Only a website is opened, to tell a list
 *  from a place's own site; a name or a Maps link is a place, with
 *  nothing asked of Google until it's sent. */
export type GivenLook = { kind: 'place'; by: 'name' | 'maps' | 'website'; name?: string } | { kind: 'list'; name: string; about: number } | { kind: 'calendar' } | { kind: 'wont-open' }
export async function lookAtGiven(raw: string, open: DraftReach['open'], pageIs?: DraftReach['pageIs']): Promise<GivenLook | null> {
  const given = readGiven(raw)
  if (!given) return null
  if (given.kind !== 'website') return { kind: 'place', by: given.kind }
  if (isCalendarAddress(given.url)) return { kind: 'calendar' }
  const home = await open(given.url)
  if (!home) return { kind: 'wont-open' }
  const name = siteName(home.body) || new URL(given.url).hostname.replace(/^www\./, '').split('.')[0]
  const list = await listOn(home, { open, pageIs })
  if (!list) return { kind: 'place', by: 'website', name }
  return { kind: 'list', name, about: 'page' in list ? listPlacesAbout(htmlToText(list.page.body)) : 0 }
}

/** Finds what was given: the place on Google, the page it belongs on, and
 *  whether the guide has it already. `page`: the page the admin picked,
 *  after "which page". */
export async function findGiven(
  raw: string,
  where: { community: Pick<Community, 'region' | 'mapCenterLabel'> & Partial<Pick<Community, 'mapCenter'>>; categories: readonly CategoryConfig[]; listed: readonly KnownPlace[]; waiting: readonly KnownPlace[]; page?: string | null; /** A place off a list: its page is never taken for a list or a calendar itself. */ onePlace?: boolean; /** What its list says of it, to tell whether Google's place is that one. */ row?: PlaceKeys; /** Its list gives it nothing but a name: no street, town or phone. */ nameOnly?: boolean; /** Only a place within the guide's reach: a list can be a whole state's. */ nearOnly?: boolean; /** The address its list gives, whole, to tell how far a place not on Maps is. */ rowAt?: string | null; /** The list's own address: never the place's own site. */ listUrl?: string },
  reach: DraftReach,
): Promise<FindAnswer> {
  const given = readGiven(raw)
  if (!given) return { ok: false, why: 'empty' }
  let name = ''
  let website: string | null = null
  let home: Page | null = null
  let place: Place | null = null
  // Where its own site says it is, for a place found there and not on Maps.
  let siteAddress: string | null = null

  if (given.kind === 'website') {
    website = given.url
    if (!where.onePlace && isCalendarAddress(given.url)) return { ok: false, why: 'calendar', url: given.url }
    home = await reach.open(given.url)
    if (!home) return { ok: false, why: 'wont-open' }
    name = siteName(home.body) || new URL(given.url).hostname.replace(/^www\./, '').split('.')[0]
    // A page that lists places, or links to its list, is a list, each
    // place its own draft.
    const list = where.onePlace ? null : await listOn(home, reach)
    // A list kept as a file: the page given is what is kept and read each
    // night, since the file's own address changes with each edition, and
    // the run reads the file from it (placeListRun's listBehind, Dec 26;
    // until then the Add box could only say the list was a file).
    if (list) {
      const kept = 'file' in list ? home : list.page
      // Whose list it is, in the page's own words, where a reader can be
      // asked: its places take that name as their certifier, and a page's
      // title ("Kashrus") is not one.
      // Its titles with its words: a list's page can name its certifier in
      // its title alone ("Kosher in Houston – Houston Kashruth
      // Association", Dec 31).
      const all = (p: Page) => `${pageTitle(p.body)}\n${htmlToText(p.body)}`
      const words = kept === home ? all(home) : `${all(home)}\n${all(kept)}`
      const owner = reach.listOwner ? await reach.listOwner(words).catch(() => null) : null
      return { ok: false, why: 'list', name: owner ?? name, home: kept, of: await whatOf(words, reach), ...(reach.listOwner && !owner ? { unsaid: true as const } : {}) }
    }
    // Google's place for it: one whose own website is this one, or goes
    // to it, or one of its name that this site says is at its address
    // (Google had Mekor Habracha under an older web address, Dec 24). A
    // place of the same name somewhere else is another place.
    const text = htmlToText(home.body)
    for (const c of ((await reach.search(`${name} ${near(where.community)}`)) ?? []).slice(0, 3)) {
      const p = await reach.place(c.placeId)
      if (!p) continue
      const same =
        sameSite(p.website, given.url) ||
        sameSite(p.website, home.url) ||
        (namesOverlap(p.name ?? '', name) && pageGivesAddress(text, p.address)) ||
        (!!p.website && namesOverlap(p.name ?? '', name) && sameSite(await reach.follow(p.website).catch(() => ''), home.url))
      if (same) {
        place = p
        break
      }
    }
  } else {
    const said = given.kind === 'maps' ? mapsName(await reach.follow(given.url).catch(() => given.url)) : given.name
    if (!said) return { ok: false, why: 'maps-link' }
    name = said
    const region = near(where.community)
    const answered = await reach.search(`${said} ${region}`)
    if (answered === null) return { ok: false, why: 'cant-ask', name: said }
    // A list that gives only a name says nothing of where: one of that
    // name counts only inside the community's own area (as far out as a
    // hospital is still its to list). A certifier's list of names can be
    // another state's (KCL's 206, given to Philly).
    const nameOnly = !!where.nameOnly
    const centre = where.community.mapCenter
    const reaches = (c: FoundOnGoogle) => !centre || !c.at || haversineMiles(centre, c.at) <= SUGGEST_MILES
    const found = nameOnly || where.nearOnly ? answered.filter(reaches) : answered
    // The first of Google's that carries the name's own words. Sharing one
    // word was enough until Dec 24, and "Agudas Achim Lawrence Mikvah"
    // was taken for a neighbour, "The Far Rockaway - Lawrence Community
    // Mikvah", whose hours were then filled in. Google's guess at anything
    // else is not what was asked for.
    const hit = found.find((c) => nameCarries(c.name, said, { address: c.address, region })) ?? found.find((c) => carriesAt(c.name, c.address, said, { region }))
    if (!hit && where.nearOnly && answered.some((c) => !reaches(c) && nameCarries(c.name, said, { address: c.address, region }))) return { ok: false, why: 'too-far', name: said }
    place = hit ? await reach.place(hit.placeId) : null
    // Off a list: Google's place is taken only when it is the place the
    // list says, asked the one way (placeIdentity.ts). Words of a name
    // were enough until Dec 31, and "Smoked on Chai BBQ", a kosher food
    // truck, was drafted as "Smoked On High BBQ", certifier and all. On
    // the matching exam this keeps 92 of 97 right matches; the other five
    // are looked for on the web, or named on the list's screen as not
    // found.
    if (place && where.row && !samePlace(where.row, { name: place.name ?? '', address: place.address, phone: place.phone })) place = null
    // Known by its name alone, Google's kind for it is the only other
    // witness: a daycare or an investment firm of that name isn't it (three
    // of four of KCL's names found near Philly, Dec 31).
    const onto = where.categories.find((c) => c.id === where.page)
    if (place && nameOnly && (!onto || kindOfPage(onto) === 'food') && place.types?.length && !sellsFoodByGoogle(place.types)) place = null
    // Not on Maps: how far it is, by where its list says it is.
    if (!place && where.nearOnly && where.rowAt) {
      const at = (await reach.search(where.rowAt))?.[0]
      if (at && !reaches(at)) return { ok: false, why: 'too-far', name: said }
    }
    website = place?.website ?? null
    // The way a person finds it (the user, Dec 24): search the web for its
    // own site, then Google Maps for the place itself. For a place Maps
    // hasn't got (a mikvah inside a shul has no pin of its own), or has
    // with no website. The site must say the name, and where Maps has the
    // place, give Maps' address: two witnesses that agree.
    // Not for a place known by nothing but a name off a list: a site found
    // by searching for that name is a guess, with nothing to check it by.
    if ((!place || !website) && reach.findSite && !(nameOnly && !place)) {
      const searched = await reach.findSite(said, region).catch(() => null)
      // The certifier's own page names the place and gives its address, and
      // isn't its site (Phoenix's butcher, Dec 31).
      const url = searched && where.listUrl && hostOf(searched) === hostOf(where.listUrl) ? null : searched
      const page = url ? await reach.open(url).catch(() => null) : null
      const text = page ? htmlToText(page.body) : ''
      const own = ownWords(said, { address: place?.address, region })
      const saysIt = !!page && (nameCarries(siteName(page.body), said, { address: place?.address, region }) || (own.length > 0 && own.every((w) => text.toLowerCase().includes(w))))
      if (page && saysIt && (!place || pageGivesAddress(text, place.address))) {
        // The address that leads to it. A site that is one app for many
        // places shows a place's page and then calls its own address
        // "/home" (a mikvah's booking site, Dec 26): opened afresh, that
        // address is nobody's. The address searched for still leads there.
        website = keptAddress(url!, page.url)
        home = page
        if (!place) {
          // Maps, asked again by what the site says: a place there at the
          // site's own address, under this name.
          // The address after its name: its own site may list others too.
          const at = addressOnPage(text, said)
          for (const c of at ? ((await reach.search(`${said} ${at}`)) ?? []).slice(0, 3) : []) {
            if (!nameCarries(c.name, said, { address: c.address, region }) || !pageGivesAddress(text, c.address)) continue
            place = await reach.place(c.placeId)
            if (place) break
          }
          if (!place) siteAddress = at
        }
      }
    }
    if (!place && !home) return { ok: false, why: 'not-found', name: said }
    // The same question of a place come to by its own site: the web search
    // for a chain's one branch lands on another's page (Minneapolis's list,
    // Dec 31: a mall's second Cinnabon was taken for its first, and lost).
    if (where.row && !samePlace(where.row, place ? { name: place.name ?? '', address: place.address, phone: place.phone } : { name: where.row.name, address: siteAddress })) return { ok: false, why: 'not-found', name: said }
  }

  if (place?.name) name = place.name
  if (place?.businessStatus === 'CLOSED_PERMANENTLY') return { ok: false, why: 'closed', name }
  // Which place this is, asked the one way (placeIdentity.ts). Until Dec
  // 25: Google's id or the website alone, so a chain's second branch was
  // "already in the guide", and a place with neither could be added twice.
  const mine = { name, address: place?.address ?? siteAddress, phone: place?.phone ?? null, website, placeId: place?.placeId ?? null }
  const same = (k: KnownPlace) => samePlace(mine, k)
  const have = where.listed.find(same)
  if (have) return { ok: false, why: 'listed', name: have.name, id: have.id }
  const queued = where.waiting.find(same)
  if (queued) return { ok: false, why: 'waiting', name: queued.name, id: queued.id, ...(place?.placeId ? { placeId: place.placeId } : {}) }

  const picked = where.page ? where.categories.find((c) => c.id === where.page) : null
  const page = picked ? { kind: kindOfPage(picked) ?? ('other' as const), category: picked } : draftCategory({ name, types: place?.types ?? [] }, where.categories)
  if (!page) return { ok: false, why: 'which-page', name }
  return {
    ok: true,
    found: { given: raw.trim(), how: given.kind, ...page, name, address: place?.address ?? siteAddress ?? '', phone: place?.phone ? formatPhone(place.phone) : '', website, place, home, ...(given.kind !== 'website' && !place && home ? { fromItsSite: true } : {}) },
  }
}

const HOW = { website: 'a website you gave', maps: 'a Maps link you gave', name: 'a name you gave' } as const

export type DraftSubmission = ResourceSubmission & { source: SubmissionSource; draft: PlaceDraft }

/** Fills the draft from the place's own site: what a person adding it
 *  would look up. A fact is written only where a reader found it; the
 *  rest is left blank and said so. Never throws: a reader that fails
 *  leaves its fact blank. */
export async function fillDraft(found: FoundPlace, where: { community: Pick<Community, 'name' | 'timezone' | 'mapCenter'>; shortExamples?: string }, reach: DraftReach): Promise<DraftSubmission> {
  const { category, kind, place: g } = found
  const f = draftFieldsOf(category)
  const fieldKeys = new Set(category.detailFields.map((x) => x.key))
  const details: Record<string, unknown> = {}
  const sources: Record<string, DraftSource> = {}
  const doubts: DraftLook[] = []
  const tried: { key: string; label: string; blankWhy: string }[] = []
  let phone = found.phone
  const set = (field: CategoryField | null | undefined, value: unknown, source: DraftSource) => {
    if (!field || value === '' || value === null || value === undefined) return
    details[field.key] = value
    sources[field.key] = source
  }
  const field = (key: string | undefined) => (key ? category.detailFields.find((x) => x.key === key) : undefined)

  // What Google keeps.
  const hasPhone = category.hasPhone !== false
  if (category.hasAddress !== false) tried.push({ key: 'address', label: 'Address', blankWhy: 'Not found on Google Maps' })
  if (hasPhone) tried.push({ key: 'phone', label: 'Phone', blankWhy: g ? 'Google has none' : 'Not found on Google Maps' })
  const websiteField = field(websiteKeyOf(category))
  if (websiteField) tried.push({ key: websiteField.key, label: websiteField.label, blankWhy: 'Google has none' })
  set(websiteField, found.website, { from: found.how === 'website' ? 'sender' : g?.website && sameSite(g.website, found.website) ? 'google' : 'site' })
  if (g) {
    if (found.fromList?.nameAlone) doubts.push({ key: 'place', label: 'Google Maps', why: found.fromList.nameAlone, kind: 'doubt' })
    if (found.address) sources.address = { from: 'google' }
    if (phone) sources.phone = { from: 'google' }
    const hours = category.detailFields.find((x) => x.type === 'hours' && !x.audienceKey)
    set(hours, g.hours, { from: 'google' })
    set(field('googleDescription'), g.description, { from: 'google' })
    if (isCategorySyncEligible(category)) {
      // As a place picked in the address box goes (placeSeed): the place,
      // and what Google gave, so approving links the listing to it.
      details.placeId = g.placeId
      if (g.businessStatus) details.businessStatus = g.businessStatus
      details.googleAutofill = {
        ...(g.name ? { name: g.name } : {}),
        ...(phone ? { phone } : {}),
        ...(g.hours && hours ? { hours: JSON.stringify(g.hours) } : {}),
        ...(g.website && websiteField && sameSite(g.website, found.website) ? { website: found.website } : {}),
        ...(g.description && field('googleDescription') ? { description: g.description } : {}),
      }
    }
  } else {
    // Found by its own site (a web search for the name): its address is
    // what that site says, and a person looks at it, with no second
    // witness.
    if (found.fromItsSite && found.address) sources.address = { from: 'site', url: found.website ?? undefined }
    // Not on Maps, and the list gives its address or phone: the list is
    // a witness to them, and they are filed as its word (Washington, Dec
    // 26: a caterer's draft had neither, with both on the list's page).
    if (!found.address && found.fromList?.address) {
      found = { ...found, address: found.fromList.address }
      sources.address = { from: 'list', url: found.fromList!.url }
    }
    if (!phone && found.fromList?.phone) {
      phone = formatPhone(found.fromList.phone)
      sources.phone = { from: 'list', url: found.fromList.url }
    }
    doubts.push({ key: 'place', label: 'Google Maps', why: found.fromItsSite ? 'Not on Google Maps: found by its own website' : 'No place there has this website', kind: 'doubt' })
  }

  // Its own site.
  const home = found.home ?? (found.website ? await reach.open(found.website).catch(() => null) : null)
  const text = home ? htmlToText(home.body) : ''
  const site = (said: string) => (!found.website ? 'No website to read' : !home ? 'Its website wouldn’t open' : said)
  if (found.website && !home) doubts.push({ key: websiteField?.key ?? 'website', label: 'Website', why: 'It wouldn’t open, so nothing was read from it', kind: 'doubt' })
  // Two witnesses (the user, Dec 24): the place's own site and Google
  // Maps. A site that gives a street address, and not Maps', may be
  // another place's, or the place has moved: a person looks.
  const siteSays = g && home ? addressOnPage(text) : null
  if (g && siteSays && !pageGivesAddress(text, g.address)) doubts.push({ key: 'address', label: 'Address', why: `Its site gives another: ${siteSays}`, kind: 'doubt' })
  const others = async (wants: readonly RegExp[]): Promise<Page[]> => {
    const got: Page[] = []
    for (const u of home ? linkedPages(home.body, home.url, wants) : []) {
      const p = await reach.open(u).catch(() => null)
      if (p) got.push(p)
    }
    return got
  }
  /** The pages its times or hours were read from, kept with the draft. */
  const pagesRead: NonNullable<PlaceDraft['pages']> = []
  /** The pages its website has for its times or its hours, read. */
  const readPages = async (): Promise<ReadNowAnswer['state']> => {
    const got = await reach.readPages(category, { name: found.name, address: found.address, phone, details: { ...details } }).catch((): ReadNowAnswer => ({ state: 'failed' }))
    if (got.state !== 'done') return got.state
    pagesRead.push(...(got.pages ?? []))
    if (got.phone && !phone) {
      phone = got.phone
      sources.phone = { from: 'site' }
    }
    for (const [k, v] of Object.entries(got.details)) {
      details[k] = v
      if (fieldKeys.has(k)) sources[k] = { from: 'site' }
    }
    return 'done'
  }

  // An institution's own dining hall or café: public ones belong in the
  // guide, and a list doesn't say which it is. Neither left out unseen nor
  // filed as any other place: the admin, who knows the town, says. A no
  // is remembered (refusedNew), so it is asked once.
  // Google's own word for the place, where it has one: on Maps, for a
  // page of places to eat or shop, and Google calls it neither.
  if (kind === 'food' && g?.types?.length && !sellsFoodByGoogle(g.types)) doubts.unshift({ key: 'kind', label: 'A place to go?', why: 'Google Maps doesn’t call it a place that sells food, or a shop', kind: 'doubt' })
  else if (found.fromList?.toGoUnsure) doubts.unshift({ key: 'kind', label: 'A place to go?', why: 'One reading of the list took it for a maker, a supplier or an institution’s own kitchen', kind: 'doubt' })
  if (found.fromList?.host) doubts.unshift({ key: 'kind', label: 'Open to the public?', why: `Part of ${found.fromList.host}: it may serve only its own people`, kind: 'doubt' })
  let notAShul: string | undefined
  if (kind === 'shul') {
    const messianic = saysMessianic(found.name, text)
    if (messianic) {
      // Not filed as a shul without a person's say (the user, Dec 23:
      // "Yes, flag it"); nothing of a shul's is drafted for it.
      notAShul = messianic
      doubts.unshift({ key: 'kind', label: 'Not a shul?', why: 'It calls itself Messianic', kind: 'doubt' })
    } else {
      const state = home && f.minyanim ? await readPages() : 'none'
      // A site that posts each week's times and no usual schedule (a
      // ShulCloud home page's "Today's Calendar"): the week was read, and
      // saying "No times found" beside it is wrong (the third Five Towns
      // rehearsal, Dec 25: Anshei Chesed, four dated parts read).
      const weeks = f.minyanim ? details[schedulesKey(f.minyanim.key)] : null
      const dated = Array.isArray(weeks) && weeks.length > 0
      if (f.minyanim) tried.push({ key: f.minyanim.key, label: f.minyanim.label, blankWhy: site(state === 'failed' ? 'Its pages couldn’t be read' : dated ? 'Its site posts each week’s times and no usual schedule' : 'No times found on its site') })
      if (home && f.denomination) {
        const more = await others(SHUL_ABOUT_LINKS)
        const got = await reach
          .movement({
            name: found.name,
            address: found.address,
            denoms: (f.denomination.options ?? []).map((o) => o.value),
            nusachs: (f.nusach?.options ?? []).map((o) => o.value),
            parts: [text.slice(0, 12_000), ...more.map((p) => htmlToText(p.body).slice(0, 8_000))],
            links: [home, ...more].flatMap((p) => outLinks(p.body, p.url)),
          })
          .catch(() => null)
        set(f.denomination, got?.denomination, { from: 'site', quote: got?.denominationQuote || undefined, url: home.url })
        set(f.nusach, got?.nusach, { from: 'site', quote: got?.nusachQuote || undefined, url: home.url })
      }
      for (const x of [f.denomination, f.nusach]) if (x) tried.push({ key: x.key, label: x.label, blankWhy: site('Its site doesn’t say') })
    }
  }

  if (kind === 'food') {
    const more = home ? await others(FOOD_ABOUT_LINKS) : []
    const pages = home ? [home, ...more] : []
    // Its certifier's own list, or one that names a certifier for it.
    const certified = found.fromList && (!found.fromList.list || found.fromList.who) ? found.fromList : undefined
    if (f.hechsher) {
      tried.push({ key: f.hechsher.key, label: f.hechsher.label, blankWhy: site('Its site names no certifier') })
      const said = certified ? undefined : pages.map((p) => ({ p, said: supervisionSaid(htmlToText(p.body)) })).find((x) => x.said)
      if (certified) {
        const choice = agencyChoice(certified.who, f.hechsher.options ?? [])
        if (choice) set(f.hechsher, choice, { from: 'list', ...(certified.entry ? { quote: certified.entry } : {}), url: certified.url })
        else if (certified.list) doubts.push({ key: f.hechsher.key, label: f.hechsher.label, why: `Its list says ${certified.who}, which isn’t one of this page’s choices`, kind: 'doubt' })
        else doubts.push({ key: f.hechsher.key, label: f.hechsher.label, why: certified.who ? `Who certifies it? It’s on ${certified.who}${certified.who.endsWith('s') ? '’' : '’s'} list` : 'Who certifies it? Its list doesn’t say', kind: 'doubt' })
        const ask = certified.notCertifiedAsk
        // Whatever else the list says of its status, on the draft's front:
        // a caterer certified only on request (Louisville) and a roaster
        // whose certificate had lapsed (Cincinnati, both Dec 31) were
        // drafted as certified, with those words behind a row to open. The
        // reader's yes or no on it wavers (11 to 16 of 16 rows); its note rarely does (15 or 16).
        const status = certified.status
        if (status && !ask && !certified.notCertified) doubts.push({ key: f.hechsher.key, label: f.hechsher.label, why: `Its list adds: ${status}`, kind: 'doubt' })
        if (ask) doubts.push({ key: f.hechsher.key, label: f.hechsher.label, why: `Its list says: “${ask}”`, kind: 'doubt' })
        // The list certifies part of the place: its own words go in the
        // page's "what isn't kosher" box, and where the page has none, to
        // the admin. A certifier named without them says more than it does.
        const not = certified.notCertified
        if (not) {
          const [flag, note] = [field(f.hechsher.caveat?.flagField), field(f.hechsher.caveat?.noteField)]
          if (choice && flag && note) {
            set(flag, true, { from: 'list', quote: not, url: certified.url })
            set(note, not, { from: 'list', quote: not, url: certified.url })
          } else doubts.push({ key: f.hechsher.key, label: f.hechsher.label, why: `Its list says: “${not}”`, kind: 'doubt' })
        }
      }
      if (said?.said) {
        const { agency, quote } = said.said
        const choice = agencyChoice(agency, f.hechsher.options ?? [])
        const known = agencyNamed(agency)
        const doubt = (why: string) => doubts.push({ key: f.hechsher!.key, label: f.hechsher!.label, why, kind: 'doubt' })
        if (!choice) doubt(`Its site says ${agency}, which isn’t one of this page’s choices`)
        else {
          set(f.hechsher, choice, { from: 'site', quote, url: said.p.url })
          // The chain's last link (Dec 23): a place saying it's certified
          // isn't the agency saying so. Its list is opened and looked
          // through for the place's name.
          if (!known) doubt(`Its site says ${agency}; their list isn’t one we can check`)
          else {
            const list = await reach.open(known.list).catch(() => null)
            const lists = list ? [list] : []
            for (const u of list ? listLinksOn(list.body, list.url).slice(0, 6) : []) {
              if (lists.some((l) => listNames(htmlToText(l.body), found.name))) break
              const p = await reach.open(u).catch(() => null)
              if (p) lists.push(p)
            }
            const on = lists.find((l) => listNames(htmlToText(l.body), found.name))
            if (on) sources[f.hechsher.key] = { from: 'list', quote, url: on.url }
            else doubt(list ? `Its site says ${agency}; not found on their list` : `Its site says ${agency}; their list wouldn’t open`)
          }
        }
      }
    }
    if (home && (f.short || f.foodType)) {
      const got = await reach
        .short({ name: found.name, summary: g?.description ?? null, kinds: g?.types ?? [], listStoreType: '', listFoodType: '', parts: pages.map((p, i) => htmlToText(p.body).slice(0, i ? 8_000 : 12_000)), examples: where.shortExamples ?? '' })
        .catch(() => null)
      set(f.short, got?.short, { from: 'site', url: home.url })
      const type = (f.foodType?.options ?? []).find((o) => [o.value, o.label].some((w) => w.trim().toLowerCase() === (got?.foodType ?? '').toLowerCase() && !!got?.foodType))
      set(f.foodType, type?.value, { from: 'site', quote: got?.foodTypeQuote || undefined, url: home.url })
    }
    // What the list's own words say it is, where its site didn't.
    if (found.fromList?.foodTypes?.length && f.foodType && !details[f.foodType.key]) {
      const kinds = typeChoices(f.foodType, found.fromList.foodTypes)
      if (kinds.length) set(f.foodType, f.foodType.multiSelect || kinds.length > 1 ? kinds : kinds[0], { from: 'list', url: found.fromList.url })
    }
    if (f.short) tried.push({ key: f.short.key, label: f.short.label, blankWhy: site('Nothing to write one from') })
    if (f.foodType) tried.push({ key: f.foodType.key, label: f.foodType.label, blankWhy: site('Its site doesn’t say') })
  }

  // A hechsher field that shows only when another field has an answer
  // (a Grocery page's Kosher Certification, under "Kosher Store"). Until
  // Dec 31 a place given its certifier was given that answer too: "a
  // certified shop is a kosher store". No list and no shop's site says
  // that. A certifier lists an ordinary supermarket for its kosher deli
  // or its bakery beside the kosher grocers (Kansas City's rehearsal: a
  // chain's branch drafted as a Kosher Store; seven such rows on Philly's
  // own two lists), and which it is the source doesn't say. So the answer
  // is the admin's, asked first; the certifier is kept and shows once
  // they give it.
  const gate = f.hechsher?.showIf
  const gateField = gate ? field(gate.field) : undefined
  if (f.hechsher && gate && gateField && details[f.hechsher.key] !== undefined && details[gate.field] === undefined) {
    doubts.push({ key: gate.field, label: gateField.label, why: `${details[f.hechsher.key]} certifies it; all of the store, or a part of it?`, kind: 'doubt' })
  }

  const blanks: DraftLook[] = []
  if (kind === 'mikvah') {
    const state = home ? await readPages() : 'none'
    // A section the site gave hours or notes for is one the mikvah has.
    const sections = hoursSections(category, f.namedHours.map((x) => x.key))
    const given = sections.filter((s) => [s.hours, s.notes].some((k) => k && k in sources))
    for (const s of given) if (s.section !== s.hours) details[s.section] = true
    // A site that is one app for many places keeps which one you came for
    // in the browser (keptAddress): its Hours screen, opened on its own, is
    // nobody's. Said as that, not as "no hours" (Memphis's mikvah, Dec 26;
    // known since the Dec 22 trial, and not yet read).
    const rewritten = !!home && !!found.website && home.url !== found.website && keptAddress(found.website, home.url) === found.website
    if (!given.length && f.namedHours.length) blanks.push({ key: f.namedHours[0].key, label: 'Hours', why: site(state === 'failed' ? 'Its pages couldn’t be read' : rewritten ? 'Its hours are on a screen of its site that only opens from inside it. Not read' : 'No hours found on its site'), kind: 'blank' })
  }

  // It goes on the place as its photo (draftPhoto.ts), so only one the page
  // itself calls its logo: a share picture is as often the building.
  const mark = home ? findLogo(home.body, home.url, found.name) : null
  const logo = mark?.sure ? mark.url : undefined
  const facts = Object.fromEntries([['address', found.address], ['phone', phone], ...Object.entries(details).filter(([k]) => fieldKeys.has(k) && field(k)?.type !== 'boolean')])
  const { look } = draftLook(tried, facts, doubts)
  return {
    category: category.id,
    name: found.name,
    anchorId: 'community',
    distance: null,
    address: found.address,
    phone: hasPhone ? phone : '',
    details,
    source: found.fromList ? { readBy: 'ai', from: (found.fromList.list || found.fromList.who) ? `${found.fromList.list || found.fromList.who}’s list, which you gave` : 'A list you gave', note: `You gave: ${found.fromList.url}` } : { readBy: 'ai', from: HOW[found.how], note: `You gave: ${found.given}` },
    // A place off a list is filed under the list, so the box can say how
    // many of its places have arrived.
    draft: { given: found.fromList?.url ?? found.given, sources, look: [...look, ...blanks], ...(pagesRead.length ? { pages: pagesRead } : {}), ...(logo ? { logo } : {}), ...(notAShul ? { notAShul } : {}) },
  }
}

/** The real reach: Google, the web (a page that refuses a plain request is
 *  drawn in a browser, as the watches do) and the AI. `close` when done. */
export function draftReach(apiKey: string, community: Pick<Community, 'name' | 'timezone' | 'mapCenter'>): DraftReach {
  const { render, close } = pageRenderer()
  return {
    search: searchPlaces,
    place: async (placeId) => {
      const p = await fetchPlaceSync(placeId)
      return p ? { ...p, placeId } : null
    },
    async open(url) {
      const why: Partial<Record<'asked' | 'drawn', Trouble>> = {}
      const plain = await fetchPublic(url, { headers: WATCH_FETCH_HEADERS, trouble: (t) => (why.asked = t) }).catch(() => null)
      if (plain?.type === 'html' && htmlToText(plain.body).length > 400) return { url: plain.url, body: plain.body }
      const drawn = render ? await render(url, (t) => (why.drawn = t)).catch(() => null) : null
      // The admin is told only that it wouldn't open: the log says why.
      if (!drawn && !plain) console.warn('[placeDraft] would not open', url, JSON.stringify(why))
      return drawn ? { url: drawn.url, body: drawn.body } : plain?.type === 'html' ? { url: plain.url, body: plain.body } : null
    },
    async follow(url) {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10_000) })
      return res.url || url
    },
    findSite: (name, where) => findOwnSite(name, where, { apiKey }),
    pageIs: (text, links) => readPageIs(text, links, { apiKey }),
    listOwner: (text) => readListOwner(text, { apiKey }),
    listOf: (words) => readListOf(words, { apiKey }),
    listPages: (title, places, pages) => readListPages(title, places, pages, { apiKey }),
    readPages: (category, draft) => readPageNow(category, draft, null, { apiKey, communityName: community.name, where: community }),
    movement: (ask) => readMovementAgreed(ask, { apiKey }),
    short: (ask) => readShort(ask, { apiKey }),
    close,
  }
}
