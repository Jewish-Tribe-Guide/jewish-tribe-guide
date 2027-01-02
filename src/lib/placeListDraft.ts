import { listedShop } from './listHandRules'
import type { CategoryConfig } from './categories'
import type { Community } from './communityStore'
import { htmlToText } from './menuReader'
import { listCaveat, listCaveatToAsk, listEntry } from './kosherListFood'
import { agencyNamed } from './kosherAgencies'
import { draftFieldsOf, hechsherPage, isShopByGoogle } from './placeDraft'
import { agencyChoice } from './placeDraftGiven'
import { fillDraft, findGiven, type DraftReach, type DraftSubmission, type KnownPlace } from './placeDraftRun'
import { heldToRules, sameRow, type Row } from './listRules'
import { samePlace, wholeName } from './placeIdentity'
import { sameSpot } from './placeMatch'
import type { ListOf } from './listOf'
import type { ListRead, ListedPlace } from './placeListRead'
import { namesCertifiers } from './placeListWatch'

// ── A list given in Add's box: each place on it, drafted (Dec 24) ─────────
// The user: "A list is a list of places", and "isn't it all just adding
// one link?". The list's page is read for its places (placeListRead.ts),
// and each place the guide doesn't have is found on Google and filed as a
// draft, as one given on its own is (placeDraftRun.ts), with one thing
// more: the list itself names its certifier. A place the guide has, one
// already waiting, and one Google can't find are counted and left.
//
// Places are done a few at a time and filed as each finishes, so a list
// cut off by the clock has still filed what it reached. The first ones are
// read in full (their own sites too); once `quickAfter` has passed the
// rest are filed with what Google and the list give, their sites unread.

export type ListDraftCount = { read: number; drafted: number; listed: number; waiting: number; notFound: number; /** Their names, as the list gives them. */ notFoundNames: string[]; /** There, and past where the guide reaches, by name. */ tooFarNames?: string[]; /** Those there was no time to look for, by name, when any. */ notReachedNames?: string[]; /** Rows Google has as one place with another row's: "The Grove (with Pizza Stop)". */ together?: string[]; /** Rows this run put somewhere: drafted, in the guide, waiting, or named above. */ met?: Row[]; notReached: number; whole: boolean }

/** A place taken from Google on a list's name for it alone: the row gives
 *  no street, and no phone that is Google's. Said, for the admin to look. */
function nameAlone(p: ListedPlace, googlePhone: string | null): { nameAlone?: string } {
  if (p.address?.trim()) return {}
  const digits = (x: string | null | undefined) => (x ?? '').replace(/\D/g, '').slice(-10)
  if (digits(p.phone).length === 10 && digits(p.phone) === digits(googlePhone)) return {}
  return { nameAlone: p.phone?.trim() ? `Its list gives another phone, ${p.phone.trim()}. Is this the place?` : `Is this the right “${p.name.trim()}”?` }
}

/** Places off one list drafted at a time: each asks Google and may draw
 *  its site in a browser. */
const AT_ONCE = 3

export async function draftList(
  list: { who: string; url: string; /** What it is of (listOf.ts): a certifier's unless said. */ of?: ListOf; page: { url: string; body: string } },
  where: { community: Pick<Community, 'region' | 'mapCenterLabel' | 'name' | 'timezone' | 'mapCenter'>; categories: readonly CategoryConfig[]; listed: readonly KnownPlace[]; waiting: readonly KnownPlace[]; shortExamples?: string },
  reach: DraftReach & { readList: (who: string, url: string, text: string) => Promise<ListRead> },
  opts: { file: (draft: DraftSubmission) => Promise<void>; now?: () => number; quickAfter: number; stopAfter: number },
): Promise<ListDraftCount> {
  const now = opts.now ?? Date.now
  const places = list.of === 'places'
  const read = await reach.readList(list.who, list.url, htmlToText(list.page.body))
  // A list that names a certifier for its places: a row with none read is given none.
  const named = !places && namesCertifiers(read.places)
  // One body named on most of its rows is the list's own, under a name or a
  // symbol of its own ("K-COR", the Council of Orthodox Rabbis of Greater
  // Detroit's); one on a row or two may be another's, and is asked about.
  const agencies = read.places.map((p) => wholeName(p.agency ?? '')).filter(Boolean)
  const itself = !places && !named && agencies.length * 2 > read.places.length
  const count: ListDraftCount = { read: read.places.length, drafted: 0, listed: 0, waiting: 0, notFound: 0, notFoundNames: [], notReached: 0, whole: read.whole }
  // A list of places a certifier names goes on a page with a hechsher: a
  // bakery or a grocery on it is still one of its places. Where the page
  // of shops has one too, what the list's own word calls a shop goes
  // there (the rehearsal, Dec 24: Gourmet Glatt and KolSave were filed
  // under Food).
  // On a list of places, each row's page was asked for (readListPages).
  const pageFor = (p: ListedPlace) => (places ? (p.page ?? null) : hechsherPage(where.categories, listedShop(p))?.id ?? null)
  // The list's own address and phone for a row, only as its page writes
  // them: a street the reading gave that the page doesn't have is no witness.
  const pageText = htmlToText(list.page.body)
  const words = pageText.replace(/\s+/g, ' ')
  const onPage = (v?: string) => (v?.trim() && words.includes(v.trim().replace(/\s+/g, ' ')) ? v.trim() : '')
  const said = (p: ListedPlace) => {
    const street = onPage(p.address)
    const address = street ? [street, p.city?.trim(), p.state?.trim()].filter(Boolean).join(', ') : ''
    return { ...(address ? { address } : {}), ...(onPage(p.phone) ? { phone: onPage(p.phone) } : {}) }
  }
  // What this run has filed, so two lines of one place file one draft.
  const filed: (KnownPlace & { row?: Row })[] = []
  // A list can name one business several times, by its counters: a
  // supermarket, its bakery, its caterer (Washington's directory, Dec 26).
  // They are one place on Maps and one draft, so the row that calls it a
  // shop goes first: a supermarket with a bakery is a supermarket, and it
  // was filed under Food for its bakery.
  const listed = read.places.map((p) => p.name)
  const queue = [...read.places].sort((a, b) => Number(listedShop(b)) - Number(listedShop(a)))
  // One place under two rows at one address, a meat kitchen and a dairy one
  // (Cincinnati, Dec 31), is one draft, and is what both rows say: until
  // then the second row's word was lost, and it was drafted as Meat.
  const kinds = (p: ListedPlace) => [...new Set(read.places.filter((q) => q === p || (!!p.address && !!q.address && sameSpot(p.address, q.address) && samePlace(p, q))).flatMap((q) => q.food_types ?? []))]
  // Where each row ended, written down as it ends: never worked out after.
  const met: Row[] = []
  const ended = (p: ListedPlace) => void met.push({ name: p.name, ...(p.address ? { address: p.address } : {}) })
  const missed = (p: ListedPlace) => {
    ended(p)
    count.notFound++
    count.notFoundNames.push(p.name)
  }
  // One place under two rows is one draft. Said when the rows' own words don't
  // make them one: a store and a counter in it that Google has as one place;
  // and a row of its own taken for another's place is not found, by name
  // (listRules.ts, rule 1). Both ways a row is found to be filed already come
  // here: Queens's list lost a restaurant's second branch by the other one.
  const joined = (p: ListedPlace, twin: (typeof filed)[number], placeId: string | null) => {
    const oneRow = !!twin.row && sameRow(p, twin.row)
    if (!oneRow && (!placeId || placeId !== twin.placeId)) return missed(p)
    if (!oneRow) count.together = [...(count.together ?? []), `${p.name.trim()} (with ${twin.name})`]
    count.waiting++
    ended(p)
  }
  const one = async (p: ListedPlace) => {
    if (now() > opts.stopAfter) {
      count.notReachedNames = [...(count.notReachedNames ?? []), p.name]
      ended(p)
      return void count.notReached++
    }
    const given = [p.name, p.address, p.city, p.state].map((x) => x?.trim()).filter(Boolean).join(', ')
    const got = await findGiven(given, { community: where.community, categories: where.categories, listed: where.listed, waiting: [...where.waiting, ...filed], page: pageFor(p), onePlace: true, nearOnly: places, rowAt: p.address?.trim() ? [p.address, p.city, p.state].map((x) => x?.trim()).filter(Boolean).join(', ') : null, row: { name: p.name, address: p.address ?? null, phone: p.phone ?? null }, listUrl: list.url, nameOnly: !p.address?.trim() && !p.city?.trim() && !p.phone?.trim() }, reach).catch(() => null)
    if (!got || !got.ok) {
      if (got?.why === 'too-far') {
        count.tooFarNames = [...(count.tooFarNames ?? []), p.name]
        return ended(p)
      }
      if (got?.why !== 'listed' && got?.why !== 'waiting') return missed(p)
      const twin = filed.find((k) => k.id === got.id)
      if (twin) return joined(p, twin, got.placeId ?? null)
      count[got.why]++
      return ended(p)
    }
    // Where the list's own words don't say what kind of place it is (a
    // directory with its kinds as tabs: Washington's, Dec 26, where two
    // supermarkets were filed under Food), Google's kinds say whether it
    // is a shop.
    const unsaid = !p.kind?.trim() && !p.store_type?.trim()
    // And a place Google calls a supermarket is one whichever of its
    // counters the row names: the list's readings differ from night to
    // night in which row comes first and what it is called (the third
    // Washington run still filed two supermarkets by their bakery rows).
    const types = got.found.place?.types ?? []
    const shops = got.found.place && (!places || got.found.kind === 'food') && (types.includes('supermarket') || (unsaid && isShopByGoogle(types))) ? hechsherPage(where.categories, true) : null
    const found = {
      ...got.found,
      ...(shops && shops.id !== got.found.category.id ? { category: shops } : {}),
      // Not on Maps: named as the list names it, not by its name and address run together.
      ...(got.found.place ? {} : { name: p.name.trim() }),
      fromList: { who: itself && !p.unsaid ? list.who : p.agency?.trim() || (places || named || p.unsaid ? '' : list.who), url: list.url, ...(places ? { list: list.who } : {}), ...(kinds(p).length ? { foodTypes: kinds(p) } : {}), ...(listEntry(p.name, pageText, listed, p.address) ? { entry: listEntry(p.name, pageText, listed, p.address) } : {}), ...(p.notes?.trim() ? { status: p.notes.trim() } : {}), ...(p.host?.trim() ? { host: p.host.trim() } : {}), ...(p.toGoUnsure ? { toGoUnsure: true } : {}), ...(listCaveat(p, pageText, listed) ? { notCertified: listCaveat(p, pageText, listed) } : {}), ...(listCaveatToAsk(p, pageText, listed) ? { notCertifiedAsk: listCaveatToAsk(p, pageText, listed) } : {}), ...(got.found.place ? nameAlone(p, got.found.place.phone) : {}), ...said(p) },
    }
    // Found while another of the same place was being found: one draft.
    // Which place it is, asked the one way (placeIdentity.ts). Until Dec
    // 26 this asked its own: the same website was the same place, so a
    // bakery and the café of the same charity, each on Maps at its own
    // address, were one draft (Washington's Sunflower Bakery was lost).
    const mine: KnownPlace = { id: `list:${filed.length}`, name: found.name, placeId: found.place?.placeId ?? null, website: found.website, address: found.place?.address ?? p.address ?? null, phone: found.place?.phone ?? p.phone ?? null }
    const twin = filed.find((k) => samePlace(mine, k))
    if (twin) return joined(p, twin, mine.placeId ?? null)
    filed.push({ ...mine, row: p })
    // Past the quick mark its own site isn't read: the reach opens nothing.
    const quick = now() > opts.quickAfter
    const draft = await fillDraft(quick ? { ...found, home: null, website: found.website } : found, { community: where.community, shortExamples: where.shortExamples }, quick ? { ...reach, open: async () => null } : reach)
    const kept = heldToRules(p, draft, found.category, list.url)
    // A page with no address has none to keep (a phone is dropped the same way).
    const held = found.category.hasAddress === false ? { ...kept, address: '' } : kept
    await opts.file(quick ? unreadSaid(held) : held)
    count.drafted++
    ended(p)
  }
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) await one(p).catch(() => missed(p))
    }),
  )
  return { ...count, met }
}

/** A draft whose site wasn't read for want of time says that, not that
 *  the site refused. */
function unreadSaid(d: DraftSubmission): DraftSubmission {
  const said = (why: string) => why.replace('It wouldn’t open, so nothing was read from it', 'Not read yet').replace('Its website wouldn’t open', 'Its website isn’t read yet')
  return { ...d, draft: { ...d.draft, look: d.draft.look.map((l) => ({ ...l, why: said(l.why) })) } }
}

const SAYS_CERTIFIER = /\b(?:va['’‘]?ad|kosher|kashru[st]h?|kashrus|rabbinical|rabbis|rabbinate|beis din|beth din|hechsher|supervision)\b/i

/** The page a certifier's places go on, with that certifier among its
 *  hechsher's choices: added when it isn't one already. A community giving
 *  its own certifier's list would otherwise have every place on it flagged
 *  "isn't one of this page's choices" until someone typed the certifier
 *  into the page's setup (Dallas Kosher's list on Philly's pages, Dec 24).
 *  Only a name that is plainly a certifier's is added: one of the agencies
 *  known here, or one whose own name says so; a list's page titled
 *  "Home" adds nothing. On every page with a hechsher field (Food, and
 *  Grocery where it has one): empty when there's none or nothing to add. */
export function withCertifier(categories: readonly CategoryConfig[], who: string): { category: CategoryConfig; added: string }[] {
  const name = who.trim().replace(/\s+/g, ' ').slice(0, 80)
  // One word that only says what such a body does ("Kashrus", a page's
  // title on Washington's Vaad's site, Dec 26) names nobody: it became a
  // choice visitors could filter by.
  const words = name.split(/\s+/).filter((w) => /[a-z]/i.test(w))
  if (!name || (!agencyNamed(name) && (!SAYS_CERTIFIER.test(name) || words.length < 2))) return []
  return categories.flatMap((page) => {
    const field = page.active !== false ? draftFieldsOf(page).hechsher : null
    if (!field || agencyChoice(name, field.options ?? [])) return []
    const detailFields = page.detailFields.map((f) => (f.key === field.key ? { ...f, options: [...(f.options ?? []), { value: name, label: name }] } : f))
    return [{ category: { ...page, detailFields }, added: name }]
  })
}

export { listedShop }
