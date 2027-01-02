'use client'

import { useEffect } from 'react'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { setupSteps, type SetupState } from '@/lib/setup'
import { rereadSetup } from '@/lib/useTodo'
import { AdminList, DoneTick, ListRow } from './AdminList'

// To do's "Set up your guide" (board "Setup"): four rows, each opening the
// screen that does it, ticked when it's saved. Gone once all four are done.
// While the site is finding places it is read again, so it says when it's
// finished without being reopened.

const AGAIN_MS = 20_000

export default function SetupChecklist({ setup }: { setup: SetupState }) {
  const base = adminBase(useCommunitySlug())
  const steps = setupSteps(setup, base)
  const done = steps.filter((s) => s.done).length
  const finding = !!setup.finding
  useEffect(() => {
    if (!finding) return
    const t = setInterval(() => void rereadSetup(), AGAIN_MS)
    return () => clearInterval(t)
  }, [finding])
  if (done === steps.length) return null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 flex-1 text-[1.0625rem] font-bold text-slate-900">Set up your guide</h2>
          <span className="text-[0.875rem] text-slate-600">
            {done} of {steps.length} done
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
          <div className="h-full rounded-full bg-green-700" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
      </div>
      <AdminList label="Set up your guide">
        {steps.map((s) => (
          <ListRow
            key={s.key}
            href={s.href}
            name={s.name}
            line={s.done ? 'Done' : s.line}
            lead={
              s.done ? (
                <DoneTick />
              ) : s.busy ? (
                <span className="size-6 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <span className="size-6 shrink-0 rounded-full border-2 border-slate-400" aria-hidden="true" />
              )
            }
          />
        ))}
      </AdminList>
    </div>
  )
}
