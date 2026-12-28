import type { CategoryConfig } from './categories'
import type { Community } from './communityStore'
import { websiteKeyOf } from './googleJob'
import type { PlaceDraft } from './placeDraft'
import { fillDraft, type DraftReach, type DraftSubmission, type FoundPlace, type KnownPlace } from './placeDraftRun'

// What the admin's Add box and a visitor's message both need around a
// draft (api/admin/drafts, messageDraft.ts).

/** A place in the guide, or waiting in To do, as findGiven knows one. */
export function knownPlace(id: string, name: string, details: Record<string, unknown> | null | undefined, category: CategoryConfig | undefined, at: { address?: string | null; phone?: string | null } = {}): KnownPlace {
  const d = details ?? {}
  const key = category ? websiteKeyOf(category) : undefined
  const placeId = d.verifiedPlaceId ?? d.placeId
  return { id, name, placeId: typeof placeId === 'string' ? placeId : null, website: key && typeof d[key] === 'string' ? (d[key] as string) : null, address: at.address ?? null, phone: at.phone ?? null, details: d }
}

/** The draft with Google's facts alone, when the reading ran out of time:
 *  the site is said to be unread, not to have refused. */
export async function fillDraftUnread(found: FoundPlace, community: Pick<Community, 'name' | 'timezone' | 'mapCenter'>, reach: DraftReach): Promise<DraftSubmission> {
  const d = await fillDraft({ ...found, home: null }, { community }, { ...reach, open: async () => null })
  const said = (why: string) => why.replace('It wouldn’t open, so nothing was read from it', 'Reading it took too long, so nothing was read from it').replace('Its website wouldn’t open', 'Its website took too long to read')
  return { ...d, draft: { ...d.draft, look: d.draft.look.map((l) => ({ ...l, why: said(l.why) })) } }
}

/** The draft with what the admin wrote beside it (Add's "Anything we
 *  should know?"), for whoever checks it in To do. */
export function withSaid<D extends { draft: PlaceDraft }>(d: D, said: string | null | undefined): D {
  const words = said?.trim()
  return words ? { ...d, draft: { ...d.draft, said: words } } : d
}
