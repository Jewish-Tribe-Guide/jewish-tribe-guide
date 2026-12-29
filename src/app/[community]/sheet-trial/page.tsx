import { Suspense } from 'react'
import { knownParams } from '@/lib/knownCommunity'
import { ListingsProvider } from '@/lib/listingsContext'
import { listApprovedResources } from '@/lib/resourceStore'
import SheetTrial from './SheetTrial'

// A TRIAL, not part of the site (docs/one-sheet-plan.md, step 1): the
// Map's list and a place's sheet built on Base UI's Drawer, with the real
// rows and the real listing inside, to see whether the library does the
// two hardest cases and to measure it. Never merged as it is.
export const instant = false

export default async function SheetTrialPage(props: { params: Promise<{ community: string }> }) {
  const { community } = await knownParams(props.params)
  const listings = await listApprovedResources(community).catch(() => null)
  return (
    <ListingsProvider listings={listings}>
      <span data-collapses-header hidden />
      <Suspense fallback={<main className="flex flex-1 flex-col" />}>
        <SheetTrial />
      </Suspense>
    </ListingsProvider>
  )
}
