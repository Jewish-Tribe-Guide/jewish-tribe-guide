'use client'

import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { jobLists } from '@/lib/watchJobList'
import { AdminBack, AdminBox, AdminEmpty, AdminRow } from './AdminUI'
import { useWatchJobsAndReload } from './useWatchJobs'

// + Add a watch: everything not already on Watches. A job the site owner
// turned off is listed as off (it came back on with a tap until Dec 24: a
// community's admin doesn't control the watches), and Other pages opens to
// add a page.

export default function AddWatchPage({ token }: { token: string }) {
  const community = useCommunitySlug()
  const base = adminBase(community)
  const { jobs } = useWatchJobsAndReload(token)
  const back = <AdminBack back={{ label: 'Watches', href: `${base}/watches` }} title="Add a watch" />
  if (!jobs.runs || !jobs.categories) return <div className="space-y-4">{back}<p className="text-sm text-muted">Loading…</p></div>
  const { more } = jobLists(jobs.categories, jobs.runs.kinds, jobs.runs.off ?? [])

  return (
    <div className="flex flex-col gap-3">
      {back}
      {more.length === 0 ? (
        <AdminEmpty>Nothing left to add.</AdminEmpty>
      ) : (
        <AdminBox>
          {more.map((m) => (m.off ? <AdminRow key={m.id} href={`${base}/watches/job/${m.id}`} name={m.name} line="Turned off" /> : <AdminRow key={m.id} href={`${base}/watches/job/${m.id}`} name={m.name} />))}
        </AdminBox>
      )}
    </div>
  )
}
