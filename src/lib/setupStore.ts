import { readAll } from './readAll'
import { getAdminClient } from './supabase/admin'
import { listCategoriesUncached } from './categoryStore'
import { readCitySetup } from './citySetupStore'
import { getCommunityAdminEmails } from './communityStore'
import type { SetupState } from './setup'

// What To do's setup checklist ticks off (setup.ts), read straight from what
// this community has saved. Uncached: it's an admin read, and a step done a
// moment ago should show as done when To do opens.

export async function getSetupState({ slug: community, region }: { slug: string; region?: string }): Promise<SetupState> {
  const db = getAdminClient()
  const [settings, admins, categories, places, found, city] = await Promise.all([
    // The row itself, not getSiteSettings: its logo falls back to none.
    db.from('site_settings').select('logo_url').eq('community_id', community).maybeSingle(),
    getCommunityAdminEmails(community),
    listCategoriesUncached(community),
    db.from('resource').select('id', { count: 'exact', head: true }).eq('community_id', community).eq('status', 'approved'),
    // Only what the finder found (citySetup.ts), and only which category.
    readAll<{ category: string }>((from, to) => db.from('submission').select('category:payload->>category').eq('community_id', community).eq('status', 'pending').not('payload->setup', 'is', null).order('id').range(from, to)),
    readCitySetup(community),
  ])
  for (const r of [settings, places, found]) if (r.error) throw new Error(`Failed to load setup: ${r.error.message}`)
  const on = categories.filter((c) => c.kind === 'listing' && c.active !== false)
  const ids = new Set(on.map((c) => c.id))
  return {
    logo: !!(settings.data as { logo_url: string | null } | null)?.logo_url?.trim(),
    admins: admins.length,
    categories: on.length,
    places: places.count ?? 0,
    chosen: !!city?.categoriesChosenAt,
    found: ((found.data ?? []) as unknown as { category: string }[]).filter((f) => ids.has(f.category)).length,
    finding: !!city?.finding && !city.finishedAt,
    looked: !!city?.finding && !!city.finishedAt,
    ...(region ? { city: region } : {}),
  }
}
