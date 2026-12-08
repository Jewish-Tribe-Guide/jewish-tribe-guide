import { getAdminClient } from './supabase/admin'
import { isHidden } from './hiddenPlaces'
import { listCategories } from './categoryStore'
import { readAll } from '@/lib/readAll'

/** Whether a listing takes votes: it is on the site (approved, not hidden) and its
 *  category has upvotes switched on. Anything else a vote would only count
 *  where nobody sees it, or where the admin turned counts off. */
export async function canVote(resourceId: string): Promise<boolean> {
  const { data, error } = await getAdminClient()
    .from('resource')
    .select('*')
    .eq('id', resourceId)
    .maybeSingle()
  if (error) throw new Error(`Failed to load the listing: ${error.message}`)
  const row = data as { status: string; category: string; community_id: string; hidden_at?: string | null } | null
  if (!row || row.status !== 'approved' || isHidden(row)) return false
  const categories = await listCategories(row.community_id)
  return categories.some((c) => c.id === row.category && c.upvotesEnabled === true)
}

// Upvote counts for every listing in a community (id → count).
//
// Scoped by a join on the listing's community rather than by an `in (…ids)`
// list. The id list put every listing's UUID in the request URL — 37 bytes
// each — and the API starts rejecting the request (a 400) somewhere between
// 600 and 900 of them, which would have failed the whole listing load, not just
// the counts. The join keeps the URL a constant size however many listings
// there are. Rows are one per vote, tallied here; the table is tiny.
export async function getVoteCounts(community: string): Promise<Map<string, number>> {
  const { data, error } = await readAll((from, to) => getAdminClient()
    .from('vote')
    .select('resource_id, resource!inner(community_id)')
    .eq('resource.community_id', community).order('resource_id').order('voter_token').range(from, to))

  if (error) throw new Error(`Failed to load votes: ${error.message}`)
  const counts = new Map<string, number>()
  for (const r of data as unknown as { resource_id: string }[]) {
    counts.set(r.resource_id, (counts.get(r.resource_id) ?? 0) + 1)
  }
  return counts
}

// Every resource this browser token has voted on — lets the client verify its
// own "did I vote" state against the real record instead of trusting a local
// cache that can be cleared/evicted independently of the vote itself (Safari's
// automatic storage eviction for infrequently-visited sites, a private window,
// "clear site data"). The vote row is the only durable copy of this; nothing
// server-side else remembers a browser's identity.
export async function getVotedResourceIds(token: string): Promise<string[]> {
  const { data, error } = await getAdminClient()
    .from('vote')
    .select('resource_id')
    .eq('voter_token', token)

  if (error) throw new Error(`Failed to load your votes: ${error.message}`)
  return (data as { resource_id: string }[]).map((r) => r.resource_id)
}

// Toggles a browser token's vote on a listing. Returns the new state + count.
// One atomic call (see the toggle_vote migration) — the old select/write/count
// sequence let two quick taps race between the select and the write.
export async function toggleVote(
  resourceId: string,
  token: string,
): Promise<{ voted: boolean; count: number }> {
  const { data, error } = await getAdminClient().rpc('toggle_vote', {
    p_resource_id: resourceId,
    p_token: token,
  })
  if (error) throw new Error(`Failed to toggle vote: ${error.message}`)

  const row = (data as { voted: boolean; vote_count: number | string }[] | null)?.[0]
  if (!row) throw new Error('Failed to toggle vote: empty response')
  // bigint comes back as a string from some PostgREST configurations.
  return { voted: row.voted, count: Number(row.vote_count) }
}
