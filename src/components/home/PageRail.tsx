'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import { loadAllPlaces } from '@/lib/loadPlaces'
import HomeRail from '@/components/home/HomeRail'
import RightNow from '@/components/home/RightNow'
import LocationControl from '@/components/home/LocationControl'
import { HeaderAddButton } from '@/components/SiteHeader'
import { useOptionalLocation } from '@/lib/locationContext'
import { useCategories, useSiteSettings } from '@/lib/contentContext'
import { useCommunityPlace, useCommunityTimezone, useContributions, useOptionalCommunitySlug } from '@/lib/communityContext'
import { useAllListings } from '@/lib/listingsContext'
import { useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { useZmanim } from '@/lib/useZmanim'
import { useNow } from '@/lib/useNow'
import { useSiteNavigation } from '@/lib/useSiteNavigation'
import { track } from '@vercel/analytics'

// The home's right column on a page that isn't the home (Dec 24): Set
// location and Tell us, the page's own menu if it has one, Right now,
// Coming up and Your places. The user, of You, Zmanim, About and Privacy on
// a computer: "should you still have the right now and general right hand
// stuff there from home page"; and of About and Privacy, "really crunched".
// One frame for every page with no map (RailFrame): the text has the
// home's middle column, and what was squeezed beside it sits here.
//
// It gathers what the home hands its own rail. Right now needs the
// community's places, which only some pages load (You): on a page that
// hasn't, the rail loads them itself, once per tab (the user, of About
// without it: "we lost right now on the right side"). `comingUp` false on
// the Zmanim page, whose whole page is that ("looks funny that we have
// zmanim on the right when we're already there"). Drawn on a computer
// only, after the page (CategoryBandFrame), so a phone loads none of it.
//
// A page with a menu of its own (About, Privacy) has that and nothing of
// the rest: Set location, Tell us and "On this page". The user, of the
// menu over Right now and Coming up: "feels like a weird mix of this page
// and all pages". So the rail is either the page's own or the site's.

export default function PageRail({ menu, comingUp = true }: { menu?: ReactNode; comingUp?: boolean }) {
  const communitySlug = useOptionalCommunitySlug()
  const categories = useCategories()
  const settings = useSiteSettings()
  const timezone = useCommunityTimezone()
  const contributions = useContributions()
  const { center } = useCommunityPlace()
  // None in the admin's preview of a page, which has no visitor and so no
  // rail (useOptionalLocation's own note).
  const location = useOptionalLocation()
  const coords = location?.coords ?? null
  const fromPage = useAllListings()
  const [loaded, setLoaded] = useState<DirectoryResource[] | null>(null)
  useEffect(() => {
    // Not for a page whose rail is its own menu: it shows no Right now.
    if (menu || fromPage !== null || !communitySlug) return
    let on = true
    loadAllPlaces(communitySlug)
      .then((places) => on && setLoaded(places))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [menu, fromPage, communitySlug])
  const own = !!menu
  const listings = own ? null : (fromPage ?? loaded)
  const now = useNow()
  const zmanim = useZmanim(coords ?? center)
  // The places the rail loaded itself aren't the page's, so it hands them over.
  const schedule = useMinyanSchedule(coords, fromPage === null ? (loaded ?? undefined) : undefined)
  const { navigate } = useSiteNavigation()
  if (!communitySlug || !location) return null
  const all = [...(categories ?? [])]
  return (
    <HomeRail
      actions={
        <>
          <LocationControl controls={location.controls} />
          {contributions.add && <HeaderAddButton testId="rail-tell-us" />}
        </>
      }
      menu={menu}
      yourPlaces={!own}
      rightNow={
        listings ? (
          <RightNow
            listings={listings}
            categories={all}
            communitySlug={communitySlug}
            timezone={timezone}
            schedule={schedule}
            zmanim={zmanim.data}
            zmanimLoading={zmanim.status === 'loading'}
            from={coords ?? center}
            items={settings.beforeCandleItems}
            onOpenListing={(item) => {
              track('listing_opened', { listing: item.name, category: item.category, source: 'today' })
              navigate('patient', 'find', { findView: item.category, findItemId: item.id })
            }}
            choice={settings.rightNowCategories}
          />
        ) : null
      }
      zmanim={comingUp && !own ? zmanim.data : null}
      categories={all}
      communitySlug={communitySlug}
      timezone={timezone}
      now={now}
      from={coords ?? center}
    />
  )
}
