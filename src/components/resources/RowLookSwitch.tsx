'use client'

import { useSharedPreference } from '@/lib/useSharedPreference'
import type { RowLook } from './GenericListingCard'

// ── Cards or a flat list ────────────────────────────────────────────────────
// A category page's rows are one flat list: search, buttons, then the
// listings read as one thing rather than a stack of separate cards (the
// user, Dec 5: "calmer and simpler"). Cards came back on Dec 11 (the
// user: "can we default to have card view instead of list?"), and the
// live site shows Cards since this branch went live (the user, Dec 11:
// "can we now do cards for prod?"). Previews and local dev keep this
// switch. They started on Cards until Dec 12, when the user asked "Let's
// have list be the default for dev": previews and local dev start on List
// now, and choosing Cards is what's remembered. The live site is unchanged.

/** The live site never shows the switch, and so always has Cards. */
export const ROW_LOOK_SWITCH = process.env.NEXT_PUBLIC_VERCEL_ENV !== 'production'

const KEY = 'jpc:row-look'

const parseLook = (raw: string | null): RowLook => (raw === 'cards' ? 'cards' : 'list')

/** The look chosen with the switch, remembered by this browser and the
 *  same on every category page. */
export function useRowLook(): [RowLook, (look: RowLook) => void] {
  const [look, store] = useSharedPreference(KEY, parseLook)
  return [ROW_LOOK_SWITCH ? look : 'cards', (value) => store(value === 'cards' ? 'cards' : null)]
}

export default function RowLookSwitch({ look, onChange }: { look: RowLook; onChange: (look: RowLook) => void }) {
  if (!ROW_LOOK_SWITCH) return null
  const option = (value: RowLook, label: string) => (
    <button
      type="button"
      aria-pressed={look === value}
      onClick={() => onChange(value)}
      className={`h-8 cursor-pointer rounded-full px-3 text-[0.8125rem] font-semibold transition-colors ${
        look === value ? 'bg-white text-slate-900 shadow-sm' : 'text-white/80 hover:text-white'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div
      role="group"
      aria-label="Row look, preview only"
      title="Preview only: the live site shows Cards"
      className="fixed left-4 bottom-[calc(var(--tab-bar-top)+1.5rem)] desktop:bottom-7 z-40 flex items-center gap-0.5 rounded-full bg-slate-800/90 p-1 shadow-lg"
    >
      {option('cards', 'Cards')}
      {option('list', 'List')}
    </div>
  )
}
