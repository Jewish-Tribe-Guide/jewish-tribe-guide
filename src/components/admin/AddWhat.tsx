'use client'

import type { CategoryConfig } from '@/lib/categories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { AdminBack, AdminBox, AdminRow, GoChevron } from './AdminUI'
import AddGiven from './AddGiven'

// Add (boards N2, M2 to M4, Dec 24; the user: "I like N2", then "a
// regular adding page. Like a form"). First the choice: the guide adds
// it, or you fill it in yourself. The guide's way is one form
// (AddGiven); by hand starts with which page the place is for, as the
// categories' rows (board U2, Nov 26), and a tap goes on to finding it.

/** Where filling it in yourself is: "Step 2 of 3". */
export function AddStep({ n }: { n: 1 | 2 | 3 }) {
  return <p className="m-0 text-[0.8125rem] font-extrabold uppercase tracking-[0.04em] text-slate-500">Step {n} of 3</p>
}

/** The two ways to add, each a screen of its own. */
export type AddHow = 'guide' | 'hand'

/** Add's first screen: the two ways, as two cards. */
export function AddChoice({ onPick, onBack, from = 'Places' }: { onPick: (how: AddHow) => void; onBack: () => void; /** What Back goes to: set-up's Add places opens this too. */ from?: string }) {
  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: from, onClick: onBack }} title="Add to the guide" />
      <div className="grid gap-3.5 desktop:grid-cols-2">
        <Way onClick={() => onPick('guide')} title="Have the guide add it" sub="Give a website, a Google Maps link or a name. We look it up and put a draft in To do." eg="A place, a list of places or a calendar" />
        <Way onClick={() => onPick('hand')} title="Fill it in yourself" sub="For a place with no website and nothing on Google." eg="You pick its page and type every fact" />
      </div>
    </div>
  )
}

function Way({ title, sub, eg, onClick }: { title: string; sub: string; eg: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex cursor-pointer items-center gap-4 rounded-[18px] border border-slate-200 bg-white px-6 py-5 text-left hover:border-slate-300 hover:bg-slate-50">
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[1.1875rem] font-bold text-slate-900">{title}</span>
        <span className="text-[0.90625rem] leading-snug text-slate-600">{sub}</span>
        <span className="text-[0.8125rem] text-slate-500">{eg}</span>
      </span>
      <GoChevron />
    </button>
  )
}

/** The guide adds it: one form, and what was added today under it. */
export function AddByGuide({ categories, onBack, token }: { categories: readonly CategoryConfig[]; onBack: () => void; token: string }) {
  return (
    <div className="flex max-w-[920px] flex-col gap-5">
      <AdminBack back={{ label: 'Add to the guide', onClick: onBack }} title="Have the guide add it" />
      <AddGiven token={token} categories={categories} />
    </div>
  )
}

/** By hand: which page the place is for. `counts`: the places on each. */
export default function AddWhat({ categories, counts, onPick, onBack }: { categories: readonly CategoryConfig[]; counts?: ReadonlyMap<string, number>; onPick: (id: string) => void; onBack: () => void }) {
  return (
    <div className="flex max-w-[920px] flex-col gap-4">
      <AdminBack back={{ label: 'Add to the guide', onClick: onBack }} title="Fill it in yourself" />
      <AddStep n={1} />
      <h2 className="m-0 text-[1.0625rem] font-bold text-slate-900">Which page is it for?</h2>
      <AdminBox>
        {categories.map((c) => {
          const n = counts?.get(c.id)
          return <AdminRow key={c.id} onClick={() => onPick(c.id)} icon={<CategoryGlyph categoryId={c.id} icon={c.icon ?? ''} className="h-5 w-5" />} name={c.label} aside={n === undefined ? undefined : `${n} ${n === 1 ? 'place' : 'places'}`} />
        })}
      </AdminBox>
    </div>
  )
}
