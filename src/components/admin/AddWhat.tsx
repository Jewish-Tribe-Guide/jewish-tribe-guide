'use client'

import type { CategoryConfig } from '@/lib/categories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { AdminBack, AdminBox, AdminRow } from './AdminUI'
import AddGiven from './AddGiven'

// Add's first step (board U2, Nov 26): what kind of place it is, as the
// categories' rows. A tap goes on to finding it: no menu and no Next.

/** Where Add is: "Step 2 of 3". */
export function AddStep({ n }: { n: 1 | 2 | 3 }) {
  return <p className="m-0 text-[0.8125rem] font-extrabold uppercase tracking-[0.04em] text-slate-500">Step {n} of 3</p>
}

/** `token`: with it, Add's one box sits over the steps (AddGiven, Dec 24):
 *  a website or a name, and the place arrives in To do filled in. The
 *  steps below are filling it in yourself. */
export default function AddWhat({ categories, onPick, onBack, token }: { categories: readonly CategoryConfig[]; onPick: (id: string) => void; onBack: () => void; token?: string }) {
  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'Back', onClick: onBack }} title="What are you adding?" />
      {token && <AddGiven token={token} categories={categories} />}
      {token && <h2 className="m-0 mt-3 text-[1.0625rem] font-bold text-slate-900">Or fill it in yourself</h2>}
      <AddStep n={1} />
      <AdminBox>
        {categories.map((c) => (
          <AdminRow key={c.id} onClick={() => onPick(c.id)} icon={<CategoryGlyph categoryId={c.id} icon={c.icon ?? ''} className="h-5 w-5" />} name={c.label} />
        ))}
      </AdminBox>
    </div>
  )
}
