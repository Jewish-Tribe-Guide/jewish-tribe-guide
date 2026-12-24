import { reportServerError } from '@/lib/serverError'
import { enforceRateLimit } from '@/lib/rateLimit'
import { communitySlugFromRequest, resolveCommunity } from '@/lib/communityStore'
import { UUID } from '@/lib/itemMarkRoutes'
import { getSentMessages } from '@/lib/sentMessageStore'
import { listApprovedResources } from '@/lib/resourceStore'
import { listCategories } from '@/lib/categoryStore'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { getOnSite, getProposed, getSubmissionStates, messageParts, messageStatus, partSaid, submissionStatus, type Place, type Said, type SubmissionState } from '@/lib/yourUpdatesStatus'
import { KEEP_MAX, type UpdateStatus } from '@/lib/yourUpdates'

// POST /api/updates   { submissions: string[], messages: string[] }
// "Your updates" on You (Nov 27, board S4c): where each update this phone
// sent stands, by the ids it kept (yourUpdates.ts). Live (with where),
// waiting, or not used; a rejection is never said louder than that. Take 2
// (Dec 11): with the listing's name and what went on the site, and a not
// used one's listing too, while it's there.
// No account: whoever holds an id can ask after it, and learns only that.
// Never cached: it's this phone's own list.

const ids = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && UUID.test(v)).slice(0, KEEP_MAX) : [])

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'your-updates', { limit: 30, windowSec: 60 })
  if (limited) return limited
  const body = (await request.json().catch(() => null)) as { submissions?: unknown; messages?: unknown } | null
  if (!body) return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
  try {
    const community = await resolveCommunity(communitySlugFromRequest(request))
    const messages = await getSentMessages(community.slug, ids(body.messages))
    const subIds = [...new Set([...ids(body.submissions), ...messages.flatMap((m) => m.submissionIds)])]
    const states = await getSubmissionStates(community.slug, subIds)
    // Listings only when one could be named: a decided suggestion's, or a
    // part of a post read into several (Dec 12), which is named waiting too.
    const decided = states.filter((s) => s.status !== 'pending')
    const approved = decided.filter((s) => s.status === 'approved').map((s) => s.id)
    const inParts = new Set(messages.filter((m) => m.submissionIds.length > 1).flatMap((m) => m.submissionIds))
    const unsaid = states.filter((s) => inParts.has(s.id) && s.status !== 'approved').map((s) => s.id)
    const [live, onSite, proposed, categories] = await Promise.all([
      decided.length || unsaid.length ? listApprovedResources(community.slug) : [],
      getOnSite(community.slug, approved).catch(() => new Map()),
      getProposed(community.slug, unsaid).catch(() => []),
      unsaid.length ? listCategories(community.slug).catch(() => []) : [],
    ])
    const byId = new Map(live.map((l) => [l.id, l]))
    const placeOf = (s: SubmissionState): Place | null => {
      if (!s.target_id) return null
      const l = s.target_type === 'listing' ? byId.get(s.target_id) : undefined
      return l ? { href: routes.listing(community.slug, l.category, listingSlug(l)), name: l.name } : null
    }
    const filed = new Map<string, UpdateStatus>(states.map((s) => [s.id, submissionStatus(s, placeOf, onSite)]))
    const statuses: Record<string, UpdateStatus> = {}
    for (const id of ids(body.submissions)) {
      const s = filed.get(id)
      if (s) statuses[id] = s
    }
    const said = new Map<string, Said>(proposed.map((p) => [p.id, partSaid(p, p.target_id ? byId.get(p.target_id) : undefined, categories)]))
    for (const m of messages) {
      const parts = messageParts(m, filed, said)
      statuses[m.id] = { ...messageStatus(m, filed), ...(parts ? { parts } : {}) }
    }
    return Response.json({ ok: true, statuses }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    reportServerError('[updates] POST failed:', err)
    return Response.json({ ok: false, error: 'Could not load your updates.' }, { status: 502 })
  }
}
