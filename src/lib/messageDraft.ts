import type { ResourceSubmission } from '@/types'
import type { CategoryConfig } from './categories'
import type { Community } from './communityStore'
import { canAskGoogle } from './googlePlaces'
import { draftReach, fillDraft, findGiven, type DraftReach, type DraftSubmission, type KnownPlace } from './placeDraftRun'
import { fillDraftUnread } from './placeDraftParts'
import { reportServerError } from './serverError'

// A visitor's new place fills itself in, as the admin's does (Dec 24).
//
// "A new bakery opened on Castor Ave", sent with Tell us, was filed with
// only what it said: a name and perhaps a street, for the admin to look
// up. The admin's own Add box had drafted a place from a name since that
// week (placeDraftRun): found on Google, its site read, each fact with
// where it came from and each blank with why. This gives a visitor's
// message the same draft, so one box is the way in for everyone and
// "Add a place yourself" could come off the public site (the user: "will
// anyone ever want to add a place themselves rather than submit in their
// own words and we/the site does the rest?").
//
// The AI reads the message and names the place; Google and the place's
// own site give the facts. Nothing the visitor said is lost: what the
// draft didn't find, their words still give, marked as theirs.

/** What was asked of the drafter: the place the message named, on the
 *  page the read put it on, and the places it could already be. */
export type DraftAsk = {
  place: { name: string; address?: string; website?: string }
  category: CategoryConfig
  categories: readonly CategoryConfig[]
  listed: readonly KnownPlace[]
  waiting: readonly KnownPlace[]
}

/** The draft; or the place it already is, in the guide or waiting in To
 *  do; or null where it couldn't be found, and the words are filed. */
export type DraftAnswer = { draft: DraftSubmission } | { already: string; where: 'listed' | 'waiting' } | null
export type Drafter = (ask: DraftAsk) => Promise<DraftAnswer>

/** The reading, given this long; then what Google gave is filed alone.
 *  A message's own read comes first in the same five minutes. */
const READ_MS = 150_000

/** What to look the place up by: its website when the message gave one
 *  (the surest), else its name with its street. */
export function givenFor(place: DraftAsk['place']): string {
  const site = place.website?.trim()
  if (site && /^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(site)) return site
  return [place.name.trim(), place.address?.trim()].filter(Boolean).join(', ')
}

/** Never throws: a draft that fails is no draft, and the words are filed. */
export function drafterWith(community: Community, reach: DraftReach, readMs = READ_MS): Drafter {
  return async ({ place, category, categories, listed, waiting }) => {
    try {
      const got = await findGiven(givenFor(place), { community, categories, listed, waiting, page: category.id, onePlace: true }, reach)
      if (!got.ok) return got.why === 'listed' || got.why === 'waiting' ? { already: got.name, where: got.why } : null
      const timedOut = new Promise<null>((done) => setTimeout(() => done(null), readMs))
      const read = fillDraft(got.found, { community }, reach).catch((err) => (reportServerError('[message/draft] reading failed:', err), null))
      return { draft: (await Promise.race([read, timedOut])) ?? (await fillDraftUnread(got.found, community, reach)) }
    } catch (err) {
      reportServerError('[message/draft] could not draft it:', err)
      return null
    }
  }
}

/** The drafter for a message, or none where the readers aren't set up. */
export function messageDrafter(community: Community, apiKey: string): { draft: Drafter; close: () => Promise<void> } | null {
  if (!canAskGoogle()) return null
  const reach = draftReach(apiKey, community)
  return { draft: drafterWith(community, reach), close: async () => void (await reach.close?.().catch(() => {})) }
}

/** The draft, with what the visitor said and it didn't find: their words
 *  fill those blanks, marked as theirs, and are no longer something to
 *  look at as missing. */
export function withSendersWords(draft: DraftSubmission, said: ResourceSubmission): ResourceSubmission & Pick<DraftSubmission, 'draft'> {
  const details: Record<string, unknown> = { ...(draft.details ?? {}) }
  const sources = { ...draft.draft.sources }
  const filled = new Set<string>()
  for (const [key, value] of Object.entries(said.details ?? {})) {
    if (key in details || value === '' || value === null || value === undefined) continue
    details[key] = value
    sources[key] = { from: 'sender' }
    filled.add(key)
  }
  const top: Partial<Record<'address' | 'phone', string>> = {}
  for (const key of ['address', 'phone'] as const) {
    if (draft[key] || !said[key]) continue
    top[key] = said[key]
    sources[key] = { from: 'sender' }
    filled.add(key)
  }
  // The draft's own `source` is the admin's box's ("a name you gave"); a
  // message's is the visitor's words, set where it's filed.
  const { source: _boxSource, ...rest } = draft
  void _boxSource
  return { ...rest, ...top, details, draft: { ...draft.draft, sources, look: draft.draft.look.filter((l) => !(l.kind === 'blank' && filled.has(l.key))) } }
}
