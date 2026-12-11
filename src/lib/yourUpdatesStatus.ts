import { getAdminClient } from './supabase/admin'
import type { SentMessage } from './sentMessageStore'
import type { SentRow, UpdateStatus } from './yourUpdates'
import type { ChangePart } from './changeParts'

// Where each of a phone's sent updates stands, for "Your updates" on You
// (Nov 27, board S4c). Server side of yourUpdates.ts.

export type SubmissionState = {
  id: string
  status: 'pending' | 'approved' | 'rejected' | 'archived'
  reviewed_at: string | null
  target_type: string
  target_id: string | null
}

/** The suggestions themselves, only what the status needs: nothing a
 *  stranger holding an id could learn more from than "live or not". */
export async function getSubmissionStates(community: string, ids: string[]): Promise<SubmissionState[]> {
  if (ids.length === 0) return []
  const { data, error } = await getAdminClient().from('submission').select('id, status, reviewed_at, target_type, target_id').eq('community_id', community).in('id', ids)
  if (error) throw new Error(`Failed to load the updates: ${error.message}`)
  return (data ?? []) as SubmissionState[]
}

/** What each approved suggestion put on the site, as the activity log
 *  saved it for What changed (changeParts): public already, on the listing.
 *  Best-effort: a log without it (before migration 069) says nothing. */
export async function getOnSite(community: string, ids: string[]): Promise<Map<string, SentRow[]>> {
  const out = new Map<string, SentRow[]>()
  if (ids.length === 0) return out
  const { data, error } = await getAdminClient().from('activity').select('submission_id, changes').eq('community_id', community).in('submission_id', ids).limit(ids.length * 4)
  if (error) return out
  for (const r of (data ?? []) as { submission_id: string | null; changes: ChangePart[] | null }[]) {
    if (!r.submission_id || !Array.isArray(r.changes)) continue
    const rows = r.changes.filter((c) => c && typeof c.value === 'string').map((c) => ({ label: c.label ?? '', value: c.value }))
    if (rows.length) out.set(r.submission_id, [...(out.get(r.submission_id) ?? []), ...rows])
  }
  return out
}

/** The listing a suggestion was about, while it's on the site. */
export type Place = { href: string; name: string }

/** One suggestion: live once approved, waiting while pending, otherwise
 *  not used (take 2, Dec 11). `placeOf` says which listing it was about,
 *  while there is one: a live one's link and name, and a not-used one's,
 *  so its sheet can still offer "See the listing". */
export function submissionStatus(s: SubmissionState, placeOf: (s: SubmissionState) => Place | null, onSite?: ReadonlyMap<string, SentRow[]>): UpdateStatus {
  const place = placeOf(s)
  const names = place ? { names: [place.name] } : {}
  if (s.status === 'approved') {
    const rows = onSite?.get(s.id)
    return { state: 'live', href: place?.href ?? null, at: s.reviewed_at ?? '', ...names, ...(rows?.length ? { onSite: rows } : {}) }
  }
  if (s.status === 'pending') return { state: 'waiting' }
  return { state: 'not_changed', ...(place ? { href: place.href } : {}), ...(s.reviewed_at ? { at: s.reviewed_at } : {}), ...names }
}

type Live = Extract<UpdateStatus, { state: 'live' }>
type NotUsed = Extract<UpdateStatus, { state: 'not_changed' }>
const unique = (xs: (string[] | undefined)[]) => [...new Set(xs.flatMap((x) => x ?? []))]

/** A post sent as it is: waiting until it's read and an admin has decided
 *  what it was read into; then live if any of that went on the site (the
 *  newest's link and time, every live listing's name, and all they put on
 *  the site), otherwise not used. */
export function messageStatus(m: Pick<SentMessage, 'status' | 'submissionIds'>, filed: ReadonlyMap<string, UpdateStatus>): UpdateStatus {
  if (m.status === 'reading') return { state: 'waiting' }
  const parts = m.submissionIds.map((id) => filed.get(id)).filter((x): x is UpdateStatus => !!x)
  const live = parts.filter((p): p is Live => p.state === 'live').sort((a, b) => b.at.localeCompare(a.at))
  if (live.length) {
    const names = unique(live.map((p) => p.names))
    const onSite = live.flatMap((p) => p.onSite ?? [])
    const { names: _n, onSite: _o, ...newest } = live[0]
    return { ...newest, ...(names.length ? { names } : {}), ...(onSite.length ? { onSite } : {}) }
  }
  // Still with an admin: a part waiting, or what the read left for them.
  if (parts.some((p) => p.state === 'waiting') || m.status === 'left') return { state: 'waiting' }
  const unused = parts.filter((p): p is NotUsed => p.state === 'not_changed')
  const names = unique(unused.map((p) => p.names))
  const first = unused.find((p) => p.href)
  const at = unused.map((p) => p.at).filter((x): x is string => !!x).sort().pop()
  return { state: 'not_changed', ...(first?.href ? { href: first.href } : {}), ...(at ? { at } : {}), ...(names.length ? { names } : {}) }
}
