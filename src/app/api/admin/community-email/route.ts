import { adminRead } from '@/lib/adminRoute'
import { communityInboundAddress } from '@/lib/inboundEmail'

// GET /api/admin/community-email — Settings › Newsletters' address to sign up with:
// the site's own address for this community (tracker 100). Since Nov 29
// that is all there is; the guide's Gmail, its script and the page
// that set them up are gone.
export const GET = adminRead(async (_request: Request, { community }) =>
  Response.json({ ok: true, email: communityInboundAddress(community.slug) }, { headers: { 'Cache-Control': 'no-store' } }),
)
