'use client'

import { useAdminSession } from '@/components/admin/AdminAuthGate'
import PlacesList from '@/components/admin/PlacesList'

// Settings › Lists. Places draws it, as a list opened shows its places.
export default function Page() {
  return <PlacesList token={useAdminSession().access_token} />
}
