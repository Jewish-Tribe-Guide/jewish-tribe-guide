import { notFound } from 'next/navigation'
import { listCommunities } from './communityStore'

/** A community page's params, once its community is known to exist.
 *
 *  Next renders a page beside its layout, not after it, so the layout's
 *  404 for an unknown community comes too late to stop the page's own
 *  reads. Without this, a scanner's /wp-config.php.bak ran every page
 *  read with "wp-config.php.bak" as the community, and Supabase's
 *  firewall answered with a Cloudflare block page that went to Sentry as
 *  "Failed to load site settings" (Dec 10). Checked against the cached
 *  community list, so no query ever leaves with a slug that isn't one.
 *  `knownCommunity.test.ts` fails on a page that reads its params
 *  any other way. */
export async function knownParams<P extends { community: string }>(params: Promise<P>): Promise<P> {
  const p = await params
  const communities = await listCommunities()
  if (!communities.some((c) => c.slug === p.community)) notFound()
  return p
}
