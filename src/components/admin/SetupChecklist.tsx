'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { setupSteps, type SetupState } from '@/lib/setup'
import { rereadSetup } from '@/lib/useTodo'
import { GoChevron } from './AdminUI'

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
    <section aria-label="Set up your guide" className="bg-white border border-slate-200 rounded-[10px]">
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <h2 className="flex-1 m-0 text-base font-bold text-slate-900">Set up your guide</h2>
          <span className="text-[0.8125rem] text-slate-600">
            {done} of {steps.length} done
          </span>
        </div>
        <div className="mt-2.5 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
          <div className="h-full bg-green-700" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
      </div>
      <ul className="m-0 p-0 list-none">
        {steps.map((s) => (
          <li key={s.key} className="border-b border-slate-100 last:border-b-0">
            <Link href={s.href} className="flex items-center gap-3 px-4 py-2.5 min-h-[56px] text-left hover:bg-slate-100" data-done={s.done}>
              {s.done ? (
                <span className="shrink-0 grid place-items-center w-6 h-6 rounded-full bg-green-700" aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="2.4">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                </span>
              ) : s.busy ? (
                <span className="size-6 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <span className="shrink-0 w-6 h-6 rounded-full border-2 border-slate-400" aria-hidden="true" />
              )}
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className={`text-[0.9375rem] font-semibold ${s.done ? 'text-slate-500' : 'text-slate-900'}`}>{s.name}</span>
                <span className="text-[0.8125rem] text-slate-600">{s.done ? 'Done' : s.line}</span>
              </span>
              <GoChevron />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
