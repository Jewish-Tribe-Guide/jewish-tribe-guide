import type { CategoryConfig } from './categories'
import type { Community } from './communityStore'
import { htmlToText } from './menuReader'
import { agencyNamed } from './kosherAgencies'
import { draftFieldsOf, hechsherPage } from './placeDraft'
import { agencyChoice } from './placeDraftGiven'
import { fillDraft, findGiven, type DraftReach, type DraftSubmission, type KnownPlace } from './placeDraftRun'
import type { ListRead, ListedPlace } from './placeListRead'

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

export type ListDraftCount = { read: number; drafted: number; listed: number; waiting: number; notFound: number; notReached: number; whole: boolean }

/** Places off one list drafted at a time: each asks Google and may draw
 *  its site in a browser. */
const AT_ONCE = 3

export async function draftList(
  list: { who: string; url: string; page: { url: string; body: string } },
  where: { community: Pick<Community, 'region' | 'mapCenterLabel' | 'name' | 'timezone' | 'mapCenter'>; categories: readonly CategoryConfig[]; listed: readonly KnownPlace[]; waiting: readonly KnownPlace[]; shortExamples?: string },
  reach: DraftReach & { readList: (who: string, url: string, text: string) => Promise<ListRead> },
  opts: { file: (draft: DraftSubmission) => Promise<void>; now?: () => number; quickAfter: number; stopAfter: number },
): Promise<ListDraftCount> {
  const now = opts.now ?? Date.now
  const read = await reach.readList(list.who, list.url, htmlToText(list.page.body))
  const count: ListDraftCount = { read: read.places.length, drafted: 0, listed: 0, waiting: 0, notFound: 0, notReached: 0, whole: read.whole }
  // A list of places a certifier names goes on a page with a hechsher: a
  // bakery or a grocery on it is still one of its places. Where the page
  // of shops has one too, what the list's own word calls a shop goes
  // there (the rehearsal, Dec 24: Gourmet Glatt and KolSave were filed
  // under Food).
  const pageFor = (p: ListedPlace) => hechsherPage(where.categories, listedShop(p))?.id ?? null
  // What this run has filed, so two lines of one place file one draft.
  const filed: KnownPlace[] = []
  const queue = [...read.places]
  const one = async (p: ListedPlace) => {
    if (now() > opts.stopAfter) return void count.notReached++
    const given = [p.name, p.address, p.city, p.state].map((x) => x?.trim()).filter(Boolean).join(', ')
    const got = await findGiven(given, { community: where.community, categories: where.categories, listed: where.listed, waiting: [...where.waiting, ...filed], page: pageFor(p), onePlace: true }, reach).catch(() => null)
    if (!got || !got.ok) {
      if (got?.why === 'listed') count.listed++
      else if (got?.why === 'waiting') count.waiting++
      else count.notFound++
      return
    }
    const found = { ...got.found, fromList: { who: list.who, url: list.url, ...(p.food_type ? { foodType: p.food_type } : {}) } }
    // Found while another of the same place was being found: one draft.
    if (filed.some((k) => (!!found.place && k.placeId === found.place.placeId) || (!!found.website && k.website === found.website))) return void count.waiting++
    filed.push({ id: `list:${filed.length}`, name: found.name, placeId: found.place?.placeId ?? null, website: found.website })
    // Past the quick mark its own site isn't read: the reach opens nothing.
    const quick = now() > opts.quickAfter
    const draft = await fillDraft(quick ? { ...found, home: null, website: found.website } : found, { community: where.community, shortExamples: where.shortExamples }, quick ? { ...reach, open: async () => null } : reach)
    await opts.file(quick ? unreadSaid(draft) : draft)
    count.drafted++
  }
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) await one(p).catch(() => void count.notFound++)
    }),
  )
  return count
}

/** A draft whose site wasn't read for want of time says that, not that
 *  the site refused. */
function unreadSaid(d: DraftSubmission): DraftSubmission {
  const said = (why: string) => why.replace('It wouldn’t open, so nothing was read from it', 'Not read yet').replace('Its website wouldn’t open', 'Its website isn’t read yet')
  return { ...d, draft: { ...d.draft, look: d.draft.look.map((l) => ({ ...l, why: said(l.why) })) } }
}

/** The list's own word for a place is a shop's: where food is bought to
 *  take home, not eaten. A shop that is also somewhere to eat ("Restaurant,
 *  Grocery"; a bakery or a bagel shop called a "Market") isn't one. */
const SHOP_WORD = /\b(?:super\s?market|grocery|grocer|mini\s?market|market|butcher|fish(?: store| market)?|meat market)\b/i
const EATING_WORD = /\b(?:restaurant|caf[eé]|pizza|pizzeria|take\s?-?out|deli|bagels?|sushi|grill|bakery|caterer|catering|ice cream)\b/i
export function listedShop(p: Pick<ListedPlace, 'kind' | 'store_type'>): boolean {
  const called = `${p.kind ?? ''} ${p.store_type ?? ''}`
  return SHOP_WORD.test(called) && !EATING_WORD.test(called)
}

const SAYS_CERTIFIER = /\b(?:vaad|va’ad|kosher|kashru[st]h?|kashrus|rabbinical|hechsher|supervision)\b/i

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
  if (!name || (!agencyNamed(name) && !SAYS_CERTIFIER.test(name))) return []
  return categories.flatMap((page) => {
    const field = page.active !== false ? draftFieldsOf(page).hechsher : null
    if (!field || agencyChoice(name, field.options ?? [])) return []
    const detailFields = page.detailFields.map((f) => (f.key === field.key ? { ...f, options: [...(f.options ?? []), { value: name, label: name }] } : f))
    return [{ category: { ...page, detailFields }, added: name }]
  })
}
