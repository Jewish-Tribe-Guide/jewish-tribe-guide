import type { ResourceRow, SubmissionRow } from '@/types'
import type { CategoryConfig } from './categories'
import { getAdminClient } from './supabase/admin'
import { FINDING_SOURCES, findingFrom, isFindingOf, watchNameOf, type Finding, type FindingJob } from './watchFindings'
import { LIST_WATCH_NAMES_LIKE } from './placeListWatch'
import { readAll } from '@/lib/readAll'

// What the job pages read of the suggestions their watches filed
// (watchFindings.ts): the ones waiting, as Findings, and when each place's
// last one was decided, so a place whose finding the admin approved or
// skipped leaves To check at once rather than at the next morning's read.

/** Every watch's name, in one order, so each job's read is the same. */
const ALL_SOURCES = [...new Set(Object.values(FINDING_SOURCES).flat())].sort()
/** Those, and every list's watch (it signs "… list (automated)"), as one
 *  filter for PostgREST: a value with a space or a bracket goes in quotes. */
export const SOURCES_FILTER = `submitted_by->>name.in.(${ALL_SOURCES.map((n) => `"${n}"`).join(',')}),submitted_by->>name.like."${LIST_WATCH_NAMES_LIKE}"`

/** When a place's last finding from this job was decided, and how. */
export type Decided = { at: string; status: 'approved' | 'rejected' }

/** `categories` may still be on its way, and are waited for only at the
 *  end: the reads start at once (Nov 24, the Watches tab's speed).
 *  `listings`, the read every Watches job shares (listResourcesForAdmin),
 *  saves reading again the places the findings name, a round trip after
 *  the findings; a route that doesn't make it leaves it out. */
export async function jobFindings(
  community: string,
  job: FindingJob,
  categories: readonly CategoryConfig[] | PromiseLike<readonly CategoryConfig[]>,
  listings?: Promise<readonly ResourceRow[]>,
): Promise<{ findings: Finding[]; decided: Map<string, Decided> }> {
  const supabase = getAdminClient()
  // Every watch's findings, in one read each: waiting (whole) and decided
  // (only when, and how: a decided one carries the page it was read from,
  // which isn't needed). Not one a watch (Nov 23: Sentry's N+1 on the
  // kosher job's three), and not one a job either: the combined jobs read
  // (/api/admin/watches/jobs) runs six of these side by side, and only an
  // identical read is made once inside its shareReads (Dec 2, the same
  // N+1 a level up). So every job asks for all of them and keeps its own,
  // as latestRuns does with the runs; they're a few dozen small rows.
  const names = FINDING_SOURCES[job]
  const nameOf = (r: { submitted_by?: unknown }) => watchNameOf(r as never)
  const read = async <T extends { submitted_by?: unknown },>(waiting: boolean): Promise<T[]> => {
    const { data, error } = await readAll((from, to) => {
      const q = supabase
        .from('submission')
        .select(waiting ? '*' : 'target_id,status,reviewed_at,submitted_by')
        .eq('community_id', community)
        .eq('target_type', 'listing')
        .or(SOURCES_FILTER)
      return (waiting ? q.eq('status', 'pending').order('created_at', { ascending: true }) : q.neq('status', 'pending')).order('id').range(from, to)
    })
    if (error) throw new Error(`Couldn’t read the findings: ${error.message}`)
    return ((data ?? []) as unknown as T[]).filter((r) => isFindingOf(job, nameOf(r)))
  }
  // In the order of the job's watches, as when each was read on its own.
  const byWatch = <T extends { submitted_by?: unknown }>(rows: T[]) => {
    // A list's cards have no place in a table of names: by whose list.
    const at = (r: T) => (names.length ? names.indexOf(nameOf(r) ?? '') : 0)
    const who = (r: T) => (names.length ? '' : (nameOf(r) ?? ''))
    return rows.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => at(a) - at(b) || who(a).localeCompare(who(b)) || i - j).map(([r]) => r)
  }
  const [waitingRows, doneRows, shared] = await Promise.all([
    read<SubmissionRow>(true),
    read<Pick<SubmissionRow, 'target_id' | 'status' | 'reviewed_at' | 'submitted_by'>>(false),
    listings ?? [],
  ])
  const pending = byWatch(waitingRows)
  const decided = new Map<string, Decided>()
  for (const s of doneRows) {
    if (s.status === 'pending' || s.status === 'withdrawn' || !s.target_id || !s.reviewed_at) continue
    const was = decided.get(s.target_id)
    if (!was || was.at < s.reviewed_at) decided.set(s.target_id, { at: s.reviewed_at, status: s.status })
  }

  const ids = [...new Set(pending.map((s) => s.target_id).filter((id): id is string => !!id))]
  const wanted = new Set(ids)
  const current = new Map<string, ResourceRow>(shared.filter((r) => wanted.has(r.id)).map((r) => [r.id, r]))
  // Not among them (no shared read, or a listing neither live nor
  // archived): read as before.
  const missing = ids.filter((id) => !current.has(id))
  if (missing.length) {
    const { data, error } = await supabase.from('resource').select('*').eq('community_id', community).in('id', missing)
    if (error) throw new Error(`Couldn’t read the listings: ${error.message}`)
    for (const r of (data ?? []) as ResourceRow[]) current.set(r.id, r)
  }
  const cats = await categories
  const fieldsOf = (category: string | undefined) => cats.find((c) => c.id === category)?.detailFields ?? []
  const findings = pending.map((s) => {
    const row = s.target_id ? current.get(s.target_id) ?? null : null
    return findingFrom(s, row, fieldsOf(row?.category ?? (s.payload as { category?: string }).category))
  })
  return { findings, decided }
}
