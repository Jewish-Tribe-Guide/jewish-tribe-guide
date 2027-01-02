'use client'

import type { CategoryConfig } from '@/lib/categories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { AdminBack } from './AdminUI'
import { AdminList, ListRow } from './AdminList'
import AddGiven from './AddGiven'

// Add (page E, boards 5 and 6, approved Jan 2): one box, for a name, a
// place's link or a list's (AddGiven), and "Fill it in yourself" under it
// for a place with nothing online. That one starts with which category the
// place is for, as the categories' rows (board U2, Nov 26), and a tap goes
// on to finding it. Until Jan 2 the two were a first screen to choose from.

/** Where filling it in yourself is: "Step 2 of 3". */
export function AddStep({ n }: { n: 1 | 2 | 3 }) {
  return <p className="m-0 text-[0.8125rem] font-extrabold uppercase tracking-[0.04em] text-slate-500">Step {n} of 3</p>
}

export function AddPlaces({ categories, token, onFillIn, onBack, from = 'Places' }: { categories: readonly CategoryConfig[]; token: string; onFillIn: () => void; onBack: () => void; /** What Back goes to: set-up and Lists open this too. */ from?: string }) {
  return (
    <div className="flex max-w-[720px] flex-col gap-4">
      <AdminBack back={{ label: from, onClick: onBack }} title="Add places" />
      <AddGiven token={token} categories={categories} onFillIn={onFillIn} />
    </div>
  )
}

/** By hand: which category the place is for. `counts`: the places on each. */
export default function AddWhat({ categories, counts, onPick, onBack }: { categories: readonly CategoryConfig[]; counts?: ReadonlyMap<string, number>; onPick: (id: string) => void; onBack: () => void }) {
  return (
    <div className="flex max-w-[920px] flex-col gap-4">
      <AdminBack back={{ label: 'Add places', onClick: onBack }} title="Fill it in yourself" />
      <AddStep n={1} />
      <h2 className="m-0 text-[1.0625rem] font-bold text-slate-900">Which category is it for?</h2>
      <AdminList label="Categories">
        {categories.map((c) => (
          <ListRow key={c.id} onClick={() => onPick(c.id)} lead={<CategoryGlyph categoryId={c.id} icon={c.icon ?? ''} className="size-6 shrink-0 text-slate-700" />} name={c.label} aside={counts?.get(c.id)} />
        ))}
      </AdminList>
    </div>
  )
}
