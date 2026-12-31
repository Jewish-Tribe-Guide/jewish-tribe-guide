import { newFinding, type Finding } from './citySetup'
import { getAdminClient } from './supabase/admin'
import { schemaMissing } from './supabase/schemaMissing'

// The community_setup table (migration 139): where a new community's finder
// is, and whether its categories were chosen. Uncached: the finder itself
// and the admin's set-up steps. Without the table nothing is looked for and
// a community is made as before. Server-only.

export type CitySetup = { finding: Finding | null; busyUntil: string | null; finishedAt: string | null; categoriesChosenAt: string | null }

type Row = { finding: Finding | null; busy_until: string | null; finished_at: string | null; categories_chosen_at: string | null }
const missing = (message: string | undefined) => schemaMissing('community_setup', message)

export async function readCitySetup(community: string): Promise<CitySetup | null> {
  const { data, error } = await getAdminClient().from('community_setup').select('finding, busy_until, finished_at, categories_chosen_at').eq('community_id', community).maybeSingle()
  if (error) {
    if (missing(error.message)) return null
    throw new Error(`Failed to read the set-up: ${error.message}`)
  }
  const r = data as Row | null
  return r ? { finding: r.finding, busyUntil: r.busy_until, finishedAt: r.finished_at, categoriesChosenAt: r.categories_chosen_at } : null
}

/** A community to find places for. False without the table. */
export async function beginFinding(community: string): Promise<boolean> {
  const { error } = await getAdminClient().from('community_setup').upsert({ community_id: community, finding: newFinding(), busy_until: null, finished_at: null, updated_at: new Date().toISOString() }, { onConflict: 'community_id' })
  if (!error) return true
  if (missing(error.message)) return false
  throw new Error(`Failed to start finding: ${error.message}`)
}

/** Takes the next stretch, for `ms`: null when another has it, when it is
 *  finished, or when there is nothing to find. One statement, so two calls
 *  at once can't both have it. */
export async function claimFinding(community: string, ms: number, now = Date.now()): Promise<Finding | null> {
  const at = new Date(now).toISOString()
  const { data, error } = await getAdminClient()
    .from('community_setup')
    .update({ busy_until: new Date(now + ms).toISOString(), updated_at: at })
    .eq('community_id', community)
    .is('finished_at', null)
    .not('finding', 'is', null)
    .or(`busy_until.is.null,busy_until.lt."${at}"`)
    .select('finding')
  if (error) {
    if (missing(error.message)) return null
    throw new Error(`Failed to take up finding: ${error.message}`)
  }
  return ((data ?? [])[0] as { finding: Finding } | undefined)?.finding ?? null
}

/** Where it is up to. `free`: the stretch is over, and another may start. */
export async function saveFinding(community: string, finding: Finding, { free = false, now = Date.now() }: { free?: boolean; now?: number } = {}): Promise<void> {
  const at = new Date(now).toISOString()
  const { error } = await getAdminClient()
    .from('community_setup')
    .update({ finding, updated_at: at, ...(free ? { busy_until: null } : {}), ...(finding.step === 'done' ? { finished_at: at } : {}) })
    .eq('community_id', community)
  if (error) throw new Error(`Failed to save finding: ${error.message}`)
}

/** Every community whose finder stopped partway: nobody has it, and it
 *  isn't through. */
export async function unfinishedFindings(now = Date.now()): Promise<string[]> {
  const { data, error } = await getAdminClient()
    .from('community_setup')
    .select('community_id')
    .is('finished_at', null)
    .not('finding', 'is', null)
    .or(`busy_until.is.null,busy_until.lt."${new Date(now).toISOString()}"`)
  if (error) {
    if (missing(error.message)) return []
    throw new Error(`Failed to list finding: ${error.message}`)
  }
  return ((data ?? []) as { community_id: string }[]).map((r) => r.community_id)
}

/** Done, on Choose your categories. False without the table. */
export async function markCategoriesChosen(community: string): Promise<boolean> {
  const at = new Date().toISOString()
  const { error } = await getAdminClient().from('community_setup').upsert({ community_id: community, categories_chosen_at: at, updated_at: at }, { onConflict: 'community_id' })
  if (!error) return true
  if (missing(error.message)) return false
  throw new Error(`Failed to save the categories’ step: ${error.message}`)
}
