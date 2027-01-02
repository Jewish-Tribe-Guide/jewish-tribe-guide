'use client'

import { useAdminSession } from '@/components/admin/AdminAuthGate'
import NameAndLogo from '@/components/admin/NameAndLogo'

export default function Page() {
  return <NameAndLogo token={useAdminSession().access_token} />
}
