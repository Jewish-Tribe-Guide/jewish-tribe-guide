import type { Metadata } from 'next'
import { knownParams } from '@/lib/knownCommunity'
import { ListingsProvider } from '@/lib/listingsContext'
import { listApprovedResources } from '@/lib/resourceStore'
import { siteUrl } from '@/lib/siteUrl'
import { routes } from '@/lib/routes'
import AllPlacesScreen from './AllPlacesScreen'

// All places (board site-alive-dec14, F): every place, A to Z, what the
// phone home's "places" number opens. Its own address, so Back and a
// reload land here.
export async function generateMetadata(props: PageProps<'/[community]/all'>): Promise<Metadata> {
  const { community } = await knownParams(props.params)
  return {
    title: 'All places',
    alternates: { canonical: `${siteUrl()}${routes.allPlaces(community)}` },
  }
}

// Waits for the server on purpose, as every community screen but About
// does: see `instant` in [community]/layout.tsx.
export const instant = false

export default async function AllPlacesPage(props: PageProps<'/[community]/all'>) {
  const { community } = await knownParams(props.params)
  // The same cached read the home's number counts.
  const listings = await listApprovedResources(community).catch((err) => {
    console.error('[all] listings failed to load:', err)
    return null
  })
  return (
    <ListingsProvider listings={listings}>
      <AllPlacesScreen />
    </ListingsProvider>
  )
}
