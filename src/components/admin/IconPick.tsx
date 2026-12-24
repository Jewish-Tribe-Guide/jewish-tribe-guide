'use client'

import { CategoryGlyph } from '@/lib/categoryIcons'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import { PAGE_ICONS } from '@/lib/pageIcon'
import { AdminBack, AdminBox } from './AdminUI'

/** A page's Icon screen (board J3): the site's line icons, each with what
 *  it is under it, four across on a phone and five on a computer. The
 *  current one is ringed; a tap picks it and goes back, where the page's
 *  Save bar saves it with its other changes. */
export default function IconPick({
  back,
  current,
  color,
  onPick,
}: {
  back: { label: string; onClick: () => void }
  current: string
  color: string
  onPick: (key: string) => void
}) {
  const known = PAGE_ICONS.some((i) => i.key === current)
  return (
    <>
      <AdminBack back={back} title="Icon" />
      <AdminBox>
        <div role="list" aria-label="Icons" className="grid grid-cols-4 md:grid-cols-5 gap-x-2 gap-y-4 p-4">
          {PAGE_ICONS.map((i) => {
            const on = known ? i.key === current : i.key === 'squares'
            return (
              <div role="listitem" key={i.key}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={i.name}
                  onClick={() => onPick(i.key)}
                  className="flex w-full flex-col items-center gap-1.5 rounded-lg py-1 cursor-pointer hover:bg-slate-50"
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${on ? 'category-circle' : ''}`}
                    // The picked one as the home draws it (board
                    // category-colour-dec13, 3), with the blue ring.
                    style={on ? { ...categoryCircleStyle(color), boxShadow: '0 0 0 2px #2563eb' } : { backgroundColor: '#f1f5f9', color: '#334155' }}
                  >
                    <CategoryGlyph categoryId={undefined} icon={i.key} className="h-6 w-6" />
                  </span>
                  <span className={`text-[0.8125rem] ${on ? 'font-bold text-slate-900' : 'text-slate-600'}`}>{i.name}</span>
                </button>
              </div>
            )
          })}
        </div>
      </AdminBox>
    </>
  )
}
