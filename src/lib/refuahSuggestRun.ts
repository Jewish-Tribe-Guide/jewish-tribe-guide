import { getAdminClient } from '@/lib/supabase/admin'
import { listCategoriesUncached } from '@/lib/categoryStore'
import { approvedIn, listResourcesForAdmin, normalizeRow } from '@/lib/resourceStore'
import { readCommunity } from '@/lib/communityStore'
import { listWatches } from '@/lib/watchStore'
import { submitListingCreate } from '@/lib/submissionStore'
import { jobsOff } from '@/lib/jobOff'
import { hasBikurCholim, sectionedBikurCholimOf } from '@/lib/categories'
import { askGoogleIfOpen, withPlaceId } from '@/lib/kosherListRun'
import { readRefuahHospital, readRefuahNear } from '@/lib/refuahRun'
import { REFUAH_NAME, REFUAH_WATCH_NAME, refuahFields, refuahHospitalId } from '@/lib/refuahWatch'
import { readAll } from '@/lib/readAll'
import { isNotOnRefuah, refuahLinkField, refuahPageUrl, refuahToSuggest, type RefuahSuggestion } from '@/lib/refuahMatch'

// Hospitals suggested from Refuah's own list (decided Dec 23): the
// database and network half; refuahMatch.ts has the rule (refuahToSuggest).
// Asks Refuah which hospitals near the community it has, and puts each one
// the guide lacks in the moderation queue as a new hospital, with what
// Refuah has for it and Google's place for its address, phone and pin. An
// admin approves each one; nothing is added on its own. Once approved, the
// daily match (refuahMatchRun.ts) gives it its watch. Server-only.

/** The most suggested on one run: a community's first run isn't a wall
 *  of cards, and the rest come on later days. */
export const SUGGEST_AT_ONCE = 8

export type RefuahSuggested = { name: string; address: string; miles: number; contacts: number; beside: string | null; google: string; note: string }

type Earlier = { status: string; payload: { name?: unknown; category?: unknown } | null; submitted_by: { name?: unknown } | null }

/** One community's run. `dry`: what it would suggest, nothing filed and
 *  Google not asked. */
export async function suggestRefuahHospitals(
  community: string,
  { dry = false, fetcher = fetch, most = SUGGEST_AT_ONCE, setup = false }: { dry?: boolean; fetcher?: typeof fetch; most?: number; /** A new community's finder: decided in Add places (citySetup.ts). */ setup?: boolean } = {},
): Promise<{ ok: true; suggested: RefuahSuggested[]; left: number } | { ok: false; error: string }> {
  const page = (await listCategoriesUncached(community)).find((c) => c.kind === 'listing' && hasBikurCholim(c))
  // Only a page with the one sectioned field: Refuah's kinds of help are
  // its sections, so a new hospital's entries have somewhere to go.
  const field = page ? sectionedBikurCholimOf(page) : null
  if (!page || !field) return { ok: true, suggested: [], left: 0 }
  const { watches, available } = await listWatches(community)
  if (!available || jobsOff(watches).includes('hospitals')) return { ok: true, suggested: [], left: 0 }
  const where = await readCommunity(community)
  const list = await readRefuahNear([where.mapCenter], fetcher)
  if ('error' in list) return { ok: false, error: list.error }
  const hospitals = approvedIn(await listResourcesForAdmin(community), [page]).map(normalizeRow)

  // Suggested before by this watch, whatever became of it, and a hospital
  // of that name waiting from anyone: neither is suggested again.
  const supabase = getAdminClient()
  const { data, error } = await readAll((from, to) => supabase.from('submission').select('status, payload, submitted_by').eq('community_id', community).eq('operation', 'create').order('id').range(from, to))
  if (error) return { ok: false, error: `Couldn’t read earlier suggestions: ${error.message}` }
  const asked = ((data ?? []) as Earlier[])
    .filter((s) => s.payload?.category === page.id && (s.submitted_by?.name === REFUAH_WATCH_NAME || s.status === 'pending'))
    .flatMap((s) => (typeof s.payload?.name === 'string' ? [s.payload.name] : []))
  // A hospital an admin said isn't on Refuah keeps its say; a Refuah page
  // on any watch is a hospital the guide has.
  const watched = new Set(watches.filter((w) => !isNotOnRefuah(w)).flatMap((w) => refuahHospitalId(w.url) ?? []))
  // And one suggested before is known by its Refuah page too, kept in its
  // note and its link field: it is filed under Google's name (below), which
  // needn't be Refuah's, so its name alone would have it suggested again.
  for (const s of (data ?? []) as Earlier[]) {
    if (s.payload?.category !== page.id) continue
    for (const found of JSON.stringify(s.payload).matchAll(/https:\/\/refuah\.com\/hospitals\/[A-Za-z0-9]+/g)) {
      const id = refuahHospitalId(found[0])
      if (id) watched.add(id)
    }
  }
  const all = refuahToSuggest(list, hospitals, where.mapCenter, { watched, asked })

  // Where the page keeps a hospital's Refuah page: filled for each one suggested.
  const linkKey = refuahLinkField(page.detailFields, hospitals, (url) => !!refuahHospitalId(url))
  const suggested: RefuahSuggested[] = []
  for (const s of all.slice(0, most)) {
    const record = await readRefuahHospital(s._id, fetcher)
    if ('error' in record) return { ok: false, error: record.error }
    const entries = refuahFields(record, new Set([field.key]), new Set(field.entryFrom ? [field.key] : []), field.key)
    const contacts = entries[field.key]?.length ?? 0
    const address = s.formattedAddress ?? ''
    const google = dry ? { closed: false, line: 'Google not asked on a dry run.' } : await askGoogleIfOpen(s.name, address)
    // A hospital Google says has closed for good isn't suggested.
    if (google.closed) continue
    const note = suggestionNote(s, contacts, google.line)
    suggested.push({ name: s.name, address, miles: s.miles, contacts, beside: s.beside, google: google.line, note })
    if (dry) continue
    await submitListingCreate(
      community,
      {
        category: page.id,
        // Google's name for the place it is tied to, as a place added in
        // Add's box is named (placeDraftRun.ts): Refuah's own had
        // "Deleware" and "Universty" on live (the user, Dec 27: "how is that
        // possible if it's connected to google"). Refuah's when Google
        // didn't find it, or found a place of another name.
        name: ('name' in google && google.name) || s.name,
        anchorId: 'community',
        distance: null,
        address,
        phone: '',
        details: withPlaceId({ ...entries, ...(linkKey ? { [linkKey]: refuahPageUrl(s._id) } : {}) }, 'placeId' in google ? google.placeId : undefined),
        // Refuah's own position for it, so it is on the map as approved.
        geo: { lat: s.latitude, lng: s.longitude },
        submittedBy: { name: REFUAH_WATCH_NAME },
        source: { readBy: 'automatic', from: REFUAH_NAME, named: REFUAH_NAME, original: note },
        // One right beside a hospital the guide has is asked about.
        ...(setup ? { setup: { from: REFUAH_NAME, ...(s.beside ? { ask: true } : {}) } } : {}),
      } as Parameters<typeof submitListingCreate>[1],
      note,
    )
  }
  return { ok: true, suggested, left: Math.max(0, all.length - most) }
}

/** The card's note: where it is on Refuah, what Refuah has for it, the
 *  guide's hospital beside it if there is one, and what Google said. */
export function suggestionNote(s: RefuahSuggestion, contacts: number, google: string): string {
  const has = contacts ? `Refuah has ${contacts} contact${contacts === 1 ? '' : 's'} for it.` : 'Refuah lists it, with no help recorded yet.'
  const beside = s.beside ? ` The guide has ${s.beside} right beside it: add this only if it is another hospital.` : ''
  return `On Refuah: ${refuahPageUrl(s._id)}. ${has}${beside} ${google}`
}

/** Every community's run, or one's: what each was sent, for the night's
 *  log. A community whose run fails doesn't stop the others. */
export async function suggestRefuahHospitalsAll(only?: string): Promise<{ community: string; suggested: number; left: number; error?: string }[]> {
  const { data, error } = await getAdminClient().from('community').select('slug')
  if (error) throw new Error(`Couldn’t list the communities: ${error.message}`)
  const out = []
  for (const { slug } of (data ?? []) as { slug: string }[]) {
    if (only && slug !== only) continue
    const got = await suggestRefuahHospitals(slug).catch((err): { ok: false; error: string } => ({ ok: false, error: err instanceof Error ? err.message : String(err) }))
    if (!got.ok) out.push({ community: slug, suggested: 0, left: 0, error: got.error })
    else if (got.suggested.length || got.left) out.push({ community: slug, suggested: got.suggested.length, left: got.left })
  }
  return out
}
