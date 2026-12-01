'use client'

import { useEffect, useState } from 'react'
import type { NightKindId } from '@/lib/jobRuns'
import { useAdminApi } from './useAdminApi'

/** The watches turned off on the Watches tab, for a field's Kept current
 *  box (board J1): they win over a page's own switches. Asked only while
 *  `wanted` (a field's screen is open), and none until they arrive. */
export function useJobsOff(token: string, wanted: boolean): readonly NightKindId[] {
  const api = useAdminApi(token)
  const [off, setOff] = useState<readonly NightKindId[]>([])
  useEffect(() => {
    if (!wanted) return
    let cancelled = false
    api
      .get<{ off?: NightKindId[] }>('/api/admin/watches?off=1')
      .then(({ off }) => !cancelled && setOff(off ?? []))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [api, wanted])
  return off
}
