'use client'

import { useAdminSession } from '@/components/admin/AdminAuthGate'
import NewslettersScreen from '@/components/admin/NewslettersScreen'

export default function Page() {
  return <NewslettersScreen token={useAdminSession().access_token} />
}
