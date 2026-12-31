import { cacheLife, cacheTag } from 'next/cache'
import { readOnSite } from './hiddenPlaces'
import { NeedsAnAdminError } from './needsAnAdmin'
import { schemaMissing } from './supabase/schemaMissing'
import { CONFIG_COMMUNITY_SLUG } from './configCommunity'
import { TAGS } from './cacheTags'
import { getAdminClient } from './supabase/admin'
import { inOneStep } from './supabase/inOneStep'
import { community as configCommunity } from '@/community.config'
import tzLookup from 'tz-lookup'
import { assertUsableSlug } from './routes'
import { isValidPinColor } from './categoryColor'

// ─────────────────────────────────────────────────────────────────────────────
// Communities — the tenant this site is currently showing.
//
// One database, one row per community, `community_id` on every content table
// (see supabase/migrations/20240101000027_communities.sql for why that shape
// rather than a database each). Everything that reads content scopes to one
// community; nothing merges across them.
//
// src/community.config.ts stays the bootstrap: a fresh install with no
// `community` rows yet still renders, using the config as a single implicit
// community. Once rows exist they win. That keeps `npm run setup` working on a
// blank database and means this module never returns an empty list.
// ─────────────────────────────────────────────────────────────────────────────

export type Community = {
  slug: string
  name: string
  shortName: string
  mission: string
  manifestDescription: string
  region: string
  timezone: string
  mapCenter: { lat: number; lng: number }
  /** What the community's admin picked as its default location
   *  ("Squirrel Hill, Pittsburgh, PA"), or absent while it's still the
   *  city picked when the community was made. */
  mapCenterLabel?: string
  themeColor: string
  backgroundColor: string
  /** Optional-module + UI capability overrides; same shapes as community.config.ts.
   *  Empty objects mean "inherit the config defaults". */
  features: Record<string, unknown>
  ui: Record<string, unknown>
  sortOrder: number
  isDefault: boolean
  /** Whether this community appears on the public switcher (GET
   *  /api/communities) and in sitemap.ts. Direct URLs to its own pages and
   *  admin console work regardless — see the migration's own comment for
   *  why. A superadmin toggles this from CommunityManager once a community
   *  is ready to go live. */
  visible: boolean
}

type Row = {
  slug: string
  name: string
  short_name: string
  mission: string
  manifest_description: string
  region: string
  timezone: string
  /** Its `label` is the place as the admin picked it (Settings, Default
   *  location); kept beside the point so the two can't drift apart, and
   *  so it needed no new column. */
  map_center: { lat: number; lng: number; label?: string } | null
  theme_color: string
  background_color: string
  features: Record<string, unknown> | null
  ui: Record<string, unknown> | null
  sort_order: number
  is_default: boolean
  visible: boolean
}

function toCommunity(row: Row): Community {
  return {
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    mission: row.mission,
    manifestDescription: row.manifest_description,
    region: row.region,
    timezone: row.timezone,
    mapCenter: row.map_center ? { lat: row.map_center.lat, lng: row.map_center.lng } : configCommunity.mapCenter,
    ...(row.map_center?.label ? { mapCenterLabel: row.map_center.label } : {}),
    themeColor: row.theme_color,
    backgroundColor: row.background_color,
    features: row.features ?? {},
    ui: row.ui ?? {},
    sortOrder: row.sort_order,
    isDefault: row.is_default,
    visible: row.visible,
  }
}

// Re-exported so existing importers keep working; defined in its own module
// so proxy.ts can use it without pulling in the Supabase client.
export { CONFIG_COMMUNITY_SLUG }

function communityFromConfig(): Community {
  return {
    slug: CONFIG_COMMUNITY_SLUG,
    name: configCommunity.name,
    shortName: configCommunity.shortName,
    mission: configCommunity.mission,
    manifestDescription: configCommunity.manifestDescription,
    region: configCommunity.region,
    timezone: configCommunity.timezone,
    mapCenter: configCommunity.mapCenter,
    themeColor: configCommunity.themeColor,
    backgroundColor: configCommunity.backgroundColor,
    features: {},
    ui: {},
    sortOrder: 0,
    isDefault: true,
    visible: true,
  }
}

/** Every community, in display order. Never empty — falls back to the config
 *  community when the table is missing or bare (fresh install, or the
 *  migration not yet run).
 *
 *  Cached: this is read on every request (the layout resolves the community
 *  from the path with it) and changes only when someone adds a community by
 *  hand. `communities` is the tag to invalidate if that ever moves into the
 *  admin. */
export async function listCommunities(): Promise<Community[]> {
  'use cache'
  cacheTag(TAGS.communities)
  cacheLife('days')
  return readCommunities()
}

/** Every community, read now rather than from the cache: the site owner's
 *  Communities list (Nov 25), which lands straight after a create and must
 *  show the one just made. The cached copy is stale-while-revalidate, so
 *  its first read after a save can be the old list. */
export async function readCommunities(): Promise<Community[]> {
  // A failed read throws, and is never cached (Nov 20, the health sweep).
  // It used to return the one community in the config, and 'use cache'
  // kept that for days: one Supabase blip and every other community's
  // pages sent visitors to the default for the rest of the cache's life.
  // Thrown, the next request asks again, and a page being refreshed in the
  // background keeps its last good copy. The config's community stays for
  // a project with no communities yet: no table, or an empty one.
  const { data, error } = await getAdminClient()
    .from('community')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
  if (error && !tableMissing('community', error.message)) throw new Error(`Couldn’t list the communities: ${error.message}`)
  if (error || !data?.length) return [communityFromConfig()]
  return (data as Row[]).map(toCommunity)
}

/** The community served when the visitor hasn't picked one — the row flagged
 *  `is_default`, else the first by sort order. */
export async function getDefaultCommunity(): Promise<Community> {
  const all = await listCommunities()
  return all.find((c) => c.isDefault) ?? all[0]
}

/** Resolves a requested slug to a real community, falling back to the default
 *  rather than erroring: a stale slug in someone's localStorage (a community
 *  that was renamed or removed) should quietly land them somewhere real. */
export async function resolveCommunity(slug: string | null | undefined): Promise<Community> {
  const all = await listCommunities()
  if (slug) {
    const hit = all.find((c) => c.slug === slug)
    if (hit) return hit
  }
  return all.find((c) => c.isDefault) ?? all[0]
}

/** resolveCommunity, read now rather than from the cache, for the watch
 *  runs: the previews' watches run outside Next (scripts/run-test-watches.mts),
 *  where a 'use cache' read throws "cacheTag() is only available with the
 *  cacheComponents config", and from Dec 6 every website and events watch
 *  there failed on it (Dec 7). One small query per run. */
export async function readCommunity(slug: string | null | undefined): Promise<Community> {
  const all = await readCommunities()
  return (slug && all.find((c) => c.slug === slug)) || all.find((c) => c.isDefault) || all[0]
}

/** The admin email configured for one community, or null if it hasn't been
 *  set yet. Server-only, and deliberately NOT part of the `Community` type /
 *  `listCommunities()`'s output — that object is serialized straight to any
 *  visitor via the public GET /api/communities (the header switcher's data
 *  source), so an admin's email has no business riding along on it. Used
 *  only by adminAuth.ts's per-community authorization check. Not cached
 *  ('use cache'/cacheTag) like listCommunities() — this is read at admin
 *  sign-in/authorization time, where a stale value could wrongly admit or
 *  reject someone right after it was changed, and it's a single indexed-row
 *  point query, not a page-render-path cost worth caching.
 *
 *  A list, not a single address — see the admin_emails migration's own
 *  comment on why a community moved from one shared login to a real
 *  per-person allowlist. Empty means "not configured yet", same meaning
 *  the old null singular value had. */
function realAdmins(emails: readonly string[] | undefined): string[] {
  return (emails ?? []).map((e) => e.trim()).filter(Boolean)
}

export async function getCommunityAdminEmails(slug: string): Promise<string[]> {
  const { data } = await getAdminClient().from('community').select('admin_emails').eq('slug', slug).maybeSingle()
  return (data as { admin_emails: string[] | null } | null)?.admin_emails ?? []
}

/** Who gets emailed about a new submission for this community — its own
 *  admin_emails, filtered against notify_muted_emails (any individual admin
 *  can mute just their own inbox — see setAdminNotifyPreference — without
 *  touching anyone else's address). `[]` when every admin has muted it;
 *  email.ts then emails every admin (notificationRecipients). */
export async function getCommunityNotifyRecipients(slug: string): Promise<string[]> {
  const { data } = await getAdminClient()
    .from('community')
    .select('admin_emails, notify_muted_emails')
    .eq('slug', slug)
    .maybeSingle()
  const row = data as { admin_emails: string[] | null; notify_muted_emails: string[] | null } | null
  const muted = new Set((row?.notify_muted_emails ?? []).map((e) => e.trim().toLowerCase()))
  return (row?.admin_emails ?? []).filter((e) => !muted.has(e.trim().toLowerCase()))
}

/** Whether ONE admin currently wants submission-notification emails for
 *  this community — the Team tab's own "Email me about new submissions"
 *  checkbox reads this, scoped to the signed-in admin's own verified email
 *  (never another admin's — see setAdminNotifyPreference). True unless
 *  that address is on notify_muted_emails. */
export async function getAdminNotifyPreference(slug: string, email: string): Promise<boolean> {
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_muted_emails')
    .eq('slug', slug)
    .maybeSingle()
  const muted = (data as { notify_muted_emails: string[] | null } | null)?.notify_muted_emails ?? []
  const target = email.trim().toLowerCase()
  return !muted.some((e) => e.trim().toLowerCase() === target)
}

/** Sets ONE admin's own submission-notification preference — the write
 *  behind PATCH /api/admin/team, which always passes the CALLER's own
 *  verified email (never a client-supplied one), so this can only ever mute
 *  or unmute the signed-in admin's own address, never anyone else's.
 *  Case-insensitively deduped against notify_muted_emails the same way
 *  addCommunityAdminEmail dedupes admin_emails. */
export async function setAdminNotifyPreference(slug: string, email: string, notify: boolean): Promise<void> {
  const target = email.trim().toLowerCase()
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_muted_emails')
    .eq('slug', slug)
    .maybeSingle()
  const current = (data as { notify_muted_emails: string[] | null } | null)?.notify_muted_emails ?? []
  const withoutTarget = current.filter((e) => e.trim().toLowerCase() !== target)
  const next = notify ? withoutTarget : [...withoutTarget, email.trim()]

  const { error } = await getAdminClient().from('community').update({ notify_muted_emails: next }).eq('slug', slug)
  if (error) throw new Error(`Failed to update notification preference: ${error.message}`)
}

/** Who to email when ONE admin approves or rejects a submission — every
 *  address on notify_review_emails EXCEPT the acting admin's own (nobody
 *  needs to be told about their own decision). Opt-IN, unlike
 *  notify_muted_emails' opt-out shape — see the notify_review_emails
 *  migration's own comment on why the two defaults differ. */
export async function getReviewActionRecipients(slug: string, actorEmail: string): Promise<string[]> {
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_review_emails')
    .eq('slug', slug)
    .maybeSingle()
  const list = (data as { notify_review_emails: string[] | null } | null)?.notify_review_emails ?? []
  const actor = actorEmail.trim().toLowerCase()
  return list.filter((e) => e.trim().toLowerCase() !== actor)
}

/** Whether ONE admin currently wants to be emailed about other admins'
 *  approve/reject decisions — the Team tab's own second checkbox reads
 *  this, scoped to the signed-in admin's own verified email (never
 *  another admin's — see setAdminReviewNotifyPreference). True only when
 *  that address is on notify_review_emails; opt-in, so false for anyone
 *  who has never turned it on. */
export async function getAdminReviewNotifyPreference(slug: string, email: string): Promise<boolean> {
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_review_emails')
    .eq('slug', slug)
    .maybeSingle()
  const list = (data as { notify_review_emails: string[] | null } | null)?.notify_review_emails ?? []
  const target = email.trim().toLowerCase()
  return list.some((e) => e.trim().toLowerCase() === target)
}

/** Sets ONE admin's own review-action-notification preference — same
 *  self-only shape as setAdminNotifyPreference: the write behind PATCH
 *  /api/admin/team always passes the CALLER's own verified email, never a
 *  client-supplied one. */
export async function setAdminReviewNotifyPreference(slug: string, email: string, notify: boolean): Promise<void> {
  const target = email.trim().toLowerCase()
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_review_emails')
    .eq('slug', slug)
    .maybeSingle()
  const current = (data as { notify_review_emails: string[] | null } | null)?.notify_review_emails ?? []
  const withoutTarget = current.filter((e) => e.trim().toLowerCase() !== target)
  const next = notify ? [...withoutTarget, email.trim()] : withoutTarget

  const { error } = await getAdminClient().from('community').update({ notify_review_emails: next }).eq('slug', slug)
  if (error) throw new Error(`Failed to update notification preference: ${error.message}`)
}

/** Every community's configured admin_emails, keyed by slug — same
 *  server-only, uncached reasoning as getCommunityAdminEmails above, just
 *  for all communities at once. Used by the superadmin communities list
 *  (GET /api/admin/communities) so /admin can show which logins govern
 *  each community, without ever putting emails on the public
 *  /api/communities payload that listCommunities()/Community feeds. */
export async function listCommunityAdminEmails(): Promise<Record<string, string[]>> {
  const { data } = await getAdminClient().from('community').select('slug, admin_emails')
  const out: Record<string, string[]> = {}
  for (const row of (data ?? []) as { slug: string; admin_emails: string[] | null }[]) {
    out[row.slug] = row.admin_emails ?? []
  }
  return out
}

/** Every community's notify_muted_emails + notify_review_emails, keyed by
 *  slug — what the superadmin console's admin roster reads to show, next to
 *  each of a community's own admin_emails, the same two preferences that
 *  admin's own Team tab lets them set for themselves (see
 *  getAdminNotifyPreference/getAdminReviewNotifyPreference above). Read-only
 *  there: this just exposes the two arrays for the client to check
 *  membership against, same derivation those two getters already do one
 *  admin at a time. */
export async function listCommunityNotifyPreferenceLists(): Promise<
  Record<string, { notifyMutedEmails: string[]; notifyReviewEmails: string[] }>
> {
  const { data } = await getAdminClient().from('community').select('slug, notify_muted_emails, notify_review_emails')
  const out: Record<string, { notifyMutedEmails: string[]; notifyReviewEmails: string[] }> = {}
  for (const row of (data ?? []) as {
    slug: string
    notify_muted_emails: string[] | null
    notify_review_emails: string[] | null
  }[]) {
    out[row.slug] = {
      notifyMutedEmails: row.notify_muted_emails ?? [],
      notifyReviewEmails: row.notify_review_emails ?? [],
    }
  }
  return out
}

/** Updates a community's admin login allowlist — superadmin action, same
 *  gate as create/delete/visibility (see PATCH /api/admin/communities/:slug).
 */
export async function setCommunityEmailLists(
  slug: string,
  updates: { adminEmails?: string[] },
): Promise<Community> {
  const update: { admin_emails?: string[] } = {}
  if (updates.adminEmails) {
    if (!realAdmins(updates.adminEmails).length) throw new NeedsAnAdminError()
    update.admin_emails = updates.adminEmails
  }

  const { data, error } = await getAdminClient().from('community').update(update).eq('slug', slug).select('*').single()
  if (error) throw new Error(`Failed to update "${slug}"'s email lists: ${error.message}`)
  return toCommunity(data as Row)
}

/** Adds one email to a community's admin allowlist — the one write a
 *  community's OWN admin console can make to it (see
 *  POST /api/admin/team), as opposed to the full replace
 *  setCommunityEmailLists offers the superadmin console. Removing is
 *  removeCommunityAdminEmail, from the Team tab. Case-
 *  insensitively deduped against what's already there; a no-op (not an
 *  error) if the email is already on the list. */
export async function addCommunityAdminEmail(slug: string, email: string): Promise<string[]> {
  const trimmed = email.trim()
  if (!trimmed) throw new Error('Email is required.')

  const current = await getCommunityAdminEmails(slug)
  const alreadyPresent = current.some((e) => e.trim().toLowerCase() === trimmed.toLowerCase())
  const next = alreadyPresent ? current : [...current, trimmed]

  if (!alreadyPresent) {
    const { error } = await getAdminClient().from('community').update({ admin_emails: next }).eq('slug', slug)
    if (error) throw new Error(`Failed to add "${trimmed}": ${error.message}`)
  }
  return next
}

/** One community's notify_muted_emails + notify_review_emails — the
 *  single-slug counterpart to listCommunityNotifyPreferenceLists, for
 *  re-reading fresh state after PATCH /api/admin/communities/:slug adds or
 *  removes an admin without pulling every community's arrays just for
 *  one. */
export async function getCommunityNotifyPreferenceLists(
  slug: string,
): Promise<{ notifyMutedEmails: string[]; notifyReviewEmails: string[] }> {
  const { data } = await getAdminClient()
    .from('community')
    .select('notify_muted_emails, notify_review_emails')
    .eq('slug', slug)
    .maybeSingle()
  const row = data as { notify_muted_emails: string[] | null; notify_review_emails: string[] | null } | null
  return { notifyMutedEmails: row?.notify_muted_emails ?? [], notifyReviewEmails: row?.notify_review_emails ?? [] }
}

/** Removes one email from a community's admin allowlist — the Team tab's
 *  Remove (DELETE /api/admin/team, which never lets anyone remove
 *  themselves). Also strips that address from
 *  notify_muted_emails and notify_review_emails in the same update, so a
 *  removed admin's old preference doesn't linger as a stale row that
 *  outlives their access — nothing else in this module ever cleaned those up
 *  before. Case-insensitive, and a no-op (not an error) if the email isn't
 *  actually on admin_emails. */
export async function removeCommunityAdminEmail(slug: string, email: string): Promise<string[]> {
  const target = email.trim().toLowerCase()
  const { data } = await getAdminClient()
    .from('community')
    .select('admin_emails, notify_muted_emails, notify_review_emails')
    .eq('slug', slug)
    .maybeSingle()
  const row = data as {
    admin_emails: string[] | null
    notify_muted_emails: string[] | null
    notify_review_emails: string[] | null
  } | null

  const admin_emails = (row?.admin_emails ?? []).filter((e) => e.trim().toLowerCase() !== target)
  if (!realAdmins(admin_emails).length) throw new NeedsAnAdminError()
  const notify_muted_emails = (row?.notify_muted_emails ?? []).filter((e) => e.trim().toLowerCase() !== target)
  const notify_review_emails = (row?.notify_review_emails ?? []).filter((e) => e.trim().toLowerCase() !== target)

  const { error } = await getAdminClient()
    .from('community')
    .update({ admin_emails, notify_muted_emails, notify_review_emails })
    .eq('slug', slug)
  if (error) throw new Error(`Failed to remove "${email.trim()}": ${error.message}`)
  return admin_emails
}

/** Every community's visibility + preview token, keyed by slug — the shape
 *  src/proxy.ts needs to decide whether a hidden community's request should
 *  be let through. Deliberately its own function rather than reusing
 *  listCommunities()/Community: the token must never ride on the public
 *  /api/communities payload (same reasoning as admin_email), and proxy.ts
 *  runs outside the request-cache lifecycle 'use cache' assumes, so this
 *  stays a plain uncached read like getCommunityAdminEmail. */
export async function listCommunityVisibility(): Promise<
  Record<string, { visible: boolean; previewToken: string }>
> {
  const { data } = await getAdminClient().from('community').select('slug, visible, preview_token')
  const out: Record<string, { visible: boolean; previewToken: string }> = {}
  for (const row of (data ?? []) as { slug: string; visible: boolean; preview_token: string }[]) {
    out[row.slug] = { visible: row.visible, previewToken: row.preview_token }
  }
  return out
}

/** Every community's preview token, keyed by slug — what CommunityManager
 *  needs to show a superadmin the shareable link for a hidden community.
 *  Same server-only/uncached reasoning as listCommunityAdminEmails. */
export async function listCommunityPreviewTokens(): Promise<Record<string, string>> {
  const { data } = await getAdminClient().from('community').select('slug, preview_token')
  const out: Record<string, string> = {}
  for (const row of (data ?? []) as { slug: string; preview_token: string }[]) {
    out[row.slug] = row.preview_token
  }
  return out
}

/** How many places each community shows (approved, not hidden), for the
 *  Communities list's "0 places" (board 3, Nov 25). One count per
 *  community: a handful of them, and no rows read. */
export async function listCommunityPlaceCounts(slugs: string[]): Promise<Record<string, number>> {
  const supabase = getAdminClient()
  const counts = await Promise.all(
    slugs.map(async (slug) => {
      const { count, error } = await readOnSite((onSite) => {
        const q = supabase.from('resource').select('id', { count: 'exact', head: true }).eq('community_id', slug).eq('status', 'approved')
        return onSite ? q.is('hidden_at', null) : q
      })
      if (error) throw new Error(`Failed to count ${slug}'s places: ${error.message}`)
      return [slug, count ?? 0] as const
    }),
  )
  return Object.fromEntries(counts)
}

/** One community's preview token — what PATCH /api/admin/communities/:slug
 *  re-reads after a save that didn't itself touch visibility, so the
 *  client's response always carries the current token regardless of which
 *  fields the request actually changed. */
export async function getCommunityPreviewToken(slug: string): Promise<string | null> {
  const { data } = await getAdminClient().from('community').select('preview_token').eq('slug', slug).maybeSingle()
  return (data as { preview_token: string | null } | null)?.preview_token ?? null
}

/** Reads the requested community slug off an incoming request. Query param
 *  only for now — the URL/subdomain shape is still undecided, and keeping the
 *  read in one place means changing it later touches this function alone.
 *
 *  Call it before a GET handler's `try`, never inside it. Reading
 *  `request.url` while Next prerenders a GET route throws Next's own
 *  "bail out of prerendering" error (Next 16.4); a `catch` that logs and
 *  answers 502 swallows it, and every build logs a "GET failed" that
 *  isn't one. scripts/buildLog.mjs fails CI's build if that comes back. */
export function communitySlugFromRequest(request: Request): string | null {
  return new URL(request.url).searchParams.get('community')
}

/** True if a valid IANA zone — `new Intl.DateTimeFormat` throws on anything
 *  else. Same check community.config.ts's own bootstrap validator uses. */
function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

/** Creates a new community — the "New Community" admin flow's write path.
 *
 *  Validates the slug the same way a category/form slug is validated
 *  (assertUsableSlug — shape + the reserved-word list, since a community
 *  slug is a first-path-segment exactly like `admin`/`inbox`/`api`), plus a
 *  live uniqueness check against existing communities, since assertUsableSlug
 *  only knows about the fixed reserved words, not what's already taken.
 *
 *  `sortOrder` is one past whatever the highest existing value is, so a new
 *  community always lands at the end of the switcher rather than needing an
 *  explicit position. `isDefault` is never settable here — the community
 *  served for a bare "/" stays a deliberate, single admin action elsewhere,
 *  not a side effect of creating a new one. */
export async function createCommunity(input: {
  slug: string
  name: string
  mission: string
  region: string
  timezone: string
  mapCenter: { lat: number; lng: number }
  themeColor: string
  backgroundColor: string
  adminEmails?: string[]
}): Promise<Community> {
  const slug = input.slug.trim().toLowerCase()
  assertUsableSlug(slug)

  const existing = await listCommunities()
  if (existing.some((c) => c.slug === slug)) {
    throw new Error(`"${slug}" is already in use by another community.`)
  }

  if (!input.name.trim()) throw new Error('Community name is required.')
  if (!realAdmins(input.adminEmails).length) throw new NeedsAnAdminError()
  if (!isValidPinColor(input.themeColor)) throw new Error('Brand color must be a hex value like #1d4ed8.')
  if (!isValidPinColor(input.backgroundColor)) throw new Error('Background color must be a hex value like #f8fafc.')
  if (!isValidTimezone(input.timezone)) throw new Error(`"${input.timezone}" is not a valid timezone.`)
  const { lat, lng } = input.mapCenter
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('Map center latitude must be between -90 and 90.')
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new Error('Map center longitude must be between -180 and 180.')

  const sortOrder = existing.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 10

  const { data, error } = await getAdminClient()
    .from('community')
    .insert({
      slug,
      name: input.name.trim(),
      short_name: input.name.trim().slice(0, 20),
      mission: input.mission.trim(),
      manifest_description: input.mission.trim(),
      region: input.region.trim(),
      timezone: input.timezone,
      map_center: input.mapCenter,
      theme_color: input.themeColor,
      background_color: input.backgroundColor,
      admin_emails: realAdmins(input.adminEmails),
      sort_order: sortOrder,
      is_default: false,
      // Starts hidden from the switcher/sitemap — see the visibility
      // migration's own comment. Its own pages and admin console work
      // immediately by direct URL; a superadmin publishes it explicitly
      // once it's ready (setCommunityVisibility below).
      visible: false,
    })
    .select('*')
    .single()

  if (error) {
    // The uniqueness check above reads listCommunities(), which is cached
    // ('days') — two creations for the same slug landing inside that
    // staleness window both pass it and fall through to the database's own
    // primary-key constraint. Re-map that to the same friendly message
    // instead of surfacing Postgres's raw constraint-violation text, the
    // same way categoryStore.createCategory does for its own singleton
    // collision.
    if (error.code === '23505') {
      throw new Error(`"${slug}" is already in use by another community.`)
    }
    throw new Error(`Failed to create community: ${error.message}`)
  }
  return toCommunity(data as Row)
}

/** Flips whether a community shows up in the public switcher/sitemap
 *  (see the visibility migration's own comment). Superadmin-only action —
 *  gated by the same GET/POST /api/admin/communities check, not any one
 *  community's own admin, since publishing a community isn't scoped to
 *  itself any more than creating one is. */
/** The community's default location as stored now, uncached: the place a
 *  visitor is taken to be until they set their own, and what it's called.
 *  For the admin's Default location screen, which must show what it just
 *  saved, not the cached copy. */
export async function getCommunityDefaultLocation(
  slug: string,
): Promise<{ center: { lat: number; lng: number }; label: string | null; region: string; timezone: string } | null> {
  const { data, error } = await getAdminClient().from('community').select('map_center, region, timezone').eq('slug', slug).maybeSingle()
  if (error) throw new Error(`Failed to read "${slug}"'s default location: ${error.message}`)
  if (!data) return null
  const row = data as Pick<Row, 'map_center' | 'region' | 'timezone'>
  return {
    center: row.map_center ? { lat: row.map_center.lat, lng: row.map_center.lng } : configCommunity.mapCenter,
    label: row.map_center?.label ?? null,
    region: row.region,
    timezone: row.timezone,
  }
}

/** Moves the community's default location (Settings, Default location):
 *  where distances, the home's zmanim and the map start until a visitor
 *  sets their own. The time zone follows the place (tz-lookup); the
 *  community's name and region don't change. */
export async function setCommunityDefaultLocation(
  slug: string,
  place: { lat: number; lng: number; label: string },
): Promise<{ center: { lat: number; lng: number }; label: string; timezone: string }> {
  const { lat, lng } = place
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError('That place has no usable location.')
  }
  const label = place.label.trim().slice(0, 200)
  if (!label) throw new RangeError('Pick a place from the list.')
  const timezone = tzLookup(lat, lng)
  const { data, error } = await getAdminClient()
    .from('community')
    .update({ map_center: { lat, lng, label }, timezone })
    .eq('slug', slug)
    .select('slug')
  if (error) throw new Error(`Failed to save "${slug}"'s default location: ${error.message}`)
  if (!data?.length) throw new Error(`No community "${slug}".`)
  return { center: { lat, lng }, label, timezone }
}

export async function setCommunityVisibility(
  slug: string,
  visible: boolean,
): Promise<{ community: Community; previewToken: string }> {
  const update: { visible: boolean; preview_token?: string } = { visible }
  // Unpublishing also rotates the preview token, so a link (or the cookie
  // proxy.ts sets from one — see that file's own comment) handed out before
  // stops working the instant the community is hidden again, instead of
  // quietly continuing to work forever off whatever token it already has.
  // Publishing doesn't need this: the token isn't meaningful while visible.
  if (!visible) update.preview_token = crypto.randomUUID()

  const { data, error } = await getAdminClient().from('community').update(update).eq('slug', slug).select('*').single()
  if (error) throw new Error(`Failed to update "${slug}"'s visibility: ${error.message}`)
  const row = data as Row & { preview_token: string }
  return { community: toCommunity(row), previewToken: row.preview_token }
}

/** Every table that carries `community_id` — the tables `deleteCommunity`
 *  sweeps before removing the `community` row itself. `community_id` is a
 *  plain column with no foreign key back to `community` (see this module's
 *  migration file's own note on why: resource.category isn't FK'd either,
 *  for the same slug-collision reason), so nothing cascades on its own —
 *  deleting a community without this would leave every one of its listings,
 *  categories, forms, submissions, etc. orphaned in the database forever,
 *  invisible but never cleaned up, and a community later created with the
 *  same slug would inherit them. A missed `watch` row keeps being checked
 *  every night. communityScopedTables.test.ts reads every migration and
 *  fails if a table with a `community_id` column is missing here. Rows
 *  within each table that reference `resource.id` (votes, the tag junction,
 *  walk routes) are left to their own existing FK cascade — see
 *  resourceStore.ts's hardDeleteArchivedResource. */
export const COMMUNITY_SCOPED_TABLES = [
  'resource',
  'category',
  'form',
  'home_section',
  'site_settings',
  'submission',
  'form_response',
  'tag',
  'subscriber',
  'campaign_banner',
  'activity',
  'daily_count',
  'search_miss_dismissal',
  'question_reading',
  'question_word',
  'menu_reading',
  'watch',
  'walk_route',
  'newsletter_setup',
  'look_again',
  'night_note',
  'ai_read',
  'job_run',
  'message_read_time',
  'sent_message',
  'blocked_sender',
  'community_setup',
] as const

/** A table whose migration hasn't been run on this project yet has nothing
 *  of the community's to delete, so a delete there is skipped rather than
 *  stopping the whole delete half-way. */
function tableMissing(table: string, message: string | undefined): boolean {
  return schemaMissing(table, message)
}

/** Permanently deletes a community and every row that belongs to it —
 *  every listing, category, form, submission, site setting, tag, hospital,
 *  form response, watch, subscriber and count. Irreversible, and there is
 *  no confirmation step in here — that belongs to the caller (see
 *  /api/admin/communities/[slug]/route.ts, which requires the admin to
 *  retype the slug, and CommunityManager.tsx, which shows the warning).
 *  Uploaded photos in storage are not removed.
 *
 *  Refuses on the default community — there must always be exactly one
 *  (community_single_default_idx), and there's no "make a different one
 *  default" flow yet to reassign it to — and when this is the only
 *  community left, since listCommunities() is documented as never empty. */
export async function deleteCommunity(slug: string): Promise<void> {
  const all = await listCommunities()
  const target = all.find((c) => c.slug === slug)
  if (!target) throw new Error(`"${slug}" is not a real community.`)
  if (target.isDefault) throw new Error('The default community cannot be deleted.')
  if (all.length <= 1) throw new Error('Cannot delete the only remaining community.')
  await deleteCommunityRows(slug)
}

/** A community just created whose setup failed partway (its content copied
 *  in part, or its screens missing): taken back out, so making it again
 *  starts clean (Nov 21, the save survey). No check against the community
 *  list, which is cached and won't have it yet; never the default, which
 *  `delete_community` refuses too. */
export async function removeUnfinishedCommunity(slug: string): Promise<void> {
  await deleteCommunityRows(slug)
}

async function deleteCommunityRows(slug: string): Promise<void> {
  if (await inOneStep('delete_community', { p_slug: slug, p_tables: [...COMMUNITY_SCOPED_TABLES] }, 'Failed to delete community')) return

  // Without migration 109: one table at a time.
  const supabase = getAdminClient()
  for (const table of COMMUNITY_SCOPED_TABLES) {
    const { error } = await supabase.from(table).delete().eq('community_id', slug)
    if (error && !tableMissing(table, error.message)) throw new Error(`Failed to delete ${table} rows: ${error.message}`)
  }

  const { error } = await supabase.from('community').delete().eq('slug', slug).eq('is_default', false)
  if (error) throw new Error(`Failed to delete community: ${error.message}`)
}
