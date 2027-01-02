'use client'

import { useCallback, useState } from 'react'
import { adminBase, ownerPages } from '@/lib/adminNav'
import { activeCampaignBanner, type CampaignBanner } from '@/lib/campaignBanner'
import { useCommunitySlug, useCommunityTimezone } from '@/lib/communityContext'
import { useSiteSettings } from '@/lib/contentContext'
import type { SiteSettings } from '@/lib/siteSettings'
import { getBrowserClient } from '@/lib/supabase/client'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import CategoryIcon from '@/components/CategoryIcon'
import { AdminList, ListRow } from './AdminList'
import { useAdminSession, useIsSuperAdmin } from './AdminAuthGate'
import { useAdminApi } from './useAdminApi'

// Settings (page E, board 10, approved Jan 2): the guide's name and logo,
// who can sign in, campaigns, and what keeps the guide current. Each row
// opens its own page. The site owner has the rest of what was under Site
// and Reports below it (adminNav's ownerPages); nobody else is shown it.

type Loaded = { settings?: Pick<SiteSettings, 'name' | 'logoUrl'>; admins?: number; banners?: CampaignBanner[] }

export default function SettingsScreen() {
  const session = useAdminSession()
  const owner = useIsSuperAdmin()
  const api = useAdminApi(session.access_token)
  const community = useCommunitySlug()
  const timezone = useCommunityTimezone()
  const base = adminBase(community)
  const site = useSiteSettings()
  const [loaded, setLoaded] = useState<Loaded>({})
  const [now] = useState(() => Date.now())
  // Each on its own: a row still opens if what it says can't be read.
  const load = useCallback(() => {
    const take = (part: Loaded) => setLoaded((l) => ({ ...l, ...part }))
    api.get<{ settings: SiteSettings }>('/api/admin/site-settings').then((r) => take({ settings: r.settings }), () => {})
    api.get<{ adminEmails: string[] }>('/api/admin/team').then((r) => take({ admins: r.adminEmails.length }), () => {})
    api.get<{ banners: CampaignBanner[] }>('/api/admin/campaign-banners').then((r) => take({ banners: r.banners }), () => {})
  }, [api])
  useLoadOnMount(load)
  const { name, logoUrl } = loaded.settings ?? site
  const campaign = loaded.banners && activeCampaignBanner(loaded.banners, now, timezone)

  return (
    <div className="flex max-w-[720px] flex-col gap-5">
      <AdminList label="Name and logo">
        <ListRow
          href={`${base}/name`}
          name={name}
          line="Name and logo"
          picture
          lead={<CategoryIcon icon="" categoryId="" iconImageUrl={logoUrl ?? undefined} initials={name.trim().charAt(0)} color="#13243a" shape="square" wholePicture className="h-13 w-13 text-xl" sizePx={52} />}
        />
      </AdminList>
      <AdminList title="Your community">
        <ListRow href={`${base}/team`} name="Admins" aside={loaded.admins} />
        <ListRow href={`${base}/campaigns`} name="Campaigns" aside={loaded.banners && (campaign ? `${campaign.title} is on` : 'None on')} />
      </AdminList>
      <AdminList title="Keeping it current">
        <ListRow href={`${base}/lists`} name="Lists" line="Checked every night for changes" />
        <ListRow href={`${base}/newsletters`} name="Newsletters" line="Read as each email comes" />
        <ListRow href={`${base}/current`} name="How it works" />
      </AdminList>
      {owner && (
        <AdminList title="Site owner">
          {ownerPages(community).map((p) => (
            <ListRow key={p.tab} href={p.href} name={p.label} />
          ))}
        </AdminList>
      )}
      {/* On a computer View the site is in the sidebar. */}
      <div className="flex flex-col items-start">
        <a href={`/${community}`} className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-primary md:hidden">
          View the site
        </a>
        <button type="button" onClick={() => void getBrowserClient().auth.signOut()} className="min-h-11 cursor-pointer text-[0.9375rem] font-semibold text-primary">
          Sign out
        </button>
        <p className="m-0 text-[0.875rem] text-slate-500 [overflow-wrap:anywhere]">{session.user.email}</p>
      </div>
    </div>
  )
}
