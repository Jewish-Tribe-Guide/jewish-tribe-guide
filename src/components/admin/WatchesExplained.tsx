'use client'

import { useState } from 'react'
import MobileSheet from '@/components/resources/MobileSheet'
import ActionDialog from '@/components/resources/ActionDialog'
import { CheckIcon, ChevronRightIcon, PeopleIcon } from '@/components/icons'
import { useIsMobile } from '@/lib/useIsMobile'
import { WATCHES_IN_COMMON } from '@/lib/watchList'

// ── How watches work (the user, Dec 11) ─────────────────────────────────────
// What every watch has in common, as the home's "Kept up by the community"
// band says how the guide stays right: one line at the top of the Watches
// tab, and the points in the site's sheet when tapped (a dialog on a
// computer). It was a paragraph above the list until Dec 11, read once and
// scrolled past every visit after. A moment, not a screen, so no address.

export default function WatchesExplained() {
  const [open, setOpen] = useState(false)
  const phone = useIsMobile()
  const body = (
    <ul className="space-y-4" data-testid="watches-in-common">
      {WATCHES_IN_COMMON.map((p, i) => (
        <li key={p.title} className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${TONES[i]}`}>{GLYPHS[i]}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-extrabold text-ink">{p.title}</span>
            <span className="block text-[0.875rem] leading-snug text-slate-700">{p.text}</span>
          </span>
        </li>
      ))}
    </ul>
  )
  const title = 'How watches work'
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-12 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 text-left hover:bg-slate-50"
      >
        <span className="text-primary">{EYE}</span>
        {/* Just what it explains: the rows below say which are off (the
            user, Dec 11: "I thought it's just explaining watches"). */}
        <span className="min-w-0 flex-1 truncate text-[0.875rem] font-extrabold leading-none text-ink">{title}</span>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
      </button>
      {phone ? (
        <MobileSheet isOpen={open} onClose={() => setOpen(false)} title={title}>
          {body}
        </MobileSheet>
      ) : (
        <ActionDialog isOpen={open} onClose={() => setOpen(false)} title={title}>
          {body}
        </ActionDialog>
      )}
    </>
  )
}

// The tab bar's eye: what's watched.
const EYE = (
  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
    <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
  </svg>
)

const TONES = ['bg-primary/10 text-primary', 'bg-emerald-50 text-emerald-700', 'bg-[#c9a45c]/15 text-[#7a5a1c]', 'bg-slate-100 text-slate-600']

const GLYPHS = [
  EYE,
  <CheckIcon key="check" className="h-5 w-5" />,
  <PeopleIcon key="people" className="h-5 w-5" />,
  <svg key="two" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 7.5v.01" />
  </svg>,
]
