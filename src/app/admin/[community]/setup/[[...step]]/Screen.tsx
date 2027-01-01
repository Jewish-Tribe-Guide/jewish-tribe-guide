'use client'

import { useParams, useRouter } from 'next/navigation'
import { useAdminSession } from '@/components/admin/AdminAuthGate'
import CategoryManager from '@/components/admin/CategoryManager'
import SetupCategories from '@/components/admin/SetupCategories'
import SetupPlaces, { SetupFound, SetupPlace } from '@/components/admin/SetupPlaces'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'

// Set-up's own screens (boards W2, W3 and W5), each at an address:
// /setup/categories, /setup/categories/new (Site's screen for a new one),
// /setup/places, /setup/places/<category> and
// /setup/places/<category>/<one found place>.
export default function SetupScreen() {
  const token = useAdminSession().access_token
  const [screen, category, id] = (useParams<{ step?: string[] }>().step ?? []).map(decodeURIComponent)
  const router = useRouter()
  const categories = `${adminBase(useCommunitySlug())}/setup/categories`
  if (screen === 'categories' && category === 'new') return <CategoryManager token={token} editingId="cat:new:own" setup onOpenEditor={() => router.push(categories)} onCloseEditor={() => router.push(categories)} />
  if (screen === 'places' && category && id) return <SetupPlace key={id} token={token} category={category} id={id} />
  if (screen === 'places' && category) return <SetupFound key={category} token={token} category={category} />
  if (screen === 'places') return <SetupPlaces token={token} />
  return <SetupCategories token={token} />
}
