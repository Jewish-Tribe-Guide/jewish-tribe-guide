'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { routes } from '@/lib/routes'
import type { CategoryConfig } from '@/lib/categories'

// ── Searched for another kind of place (board P6, Dec 16) ────────────────────
// "mikvah" typed on Food: nothing here is one, so in place of the list the
// page says so and offers where it is, a row per category the word names,
// with how many places it holds, then the whole guide's search for the same
// words. As a store's search does for an aisle it doesn't stock: "Nothing
// in Food", then where to go.

function useCount(community: string, categoryId: string) {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    // The same cached read the category's own page makes.
    fetch(`/api/resources?category=${encodeURIComponent(categoryId)}&community=${encodeURIComponent(community)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (live && body?.ok && Array.isArray(body.resources)) setCount(body.resources.length)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [community, categoryId])
  return count
}

const rowClass = 'flex min-h-[68px] items-center gap-3.5 px-4 py-3 hover:bg-slate-50 active:bg-slate-100'
const iconClass = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-ink'
const chevron = (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="ml-auto h-4 w-4 shrink-0 text-slate-400">
    <path d="m9 6 6 6-6 6" />
  </svg>
)

function CategoryRow({ community, category }: { community: string; category: CategoryConfig }) {
  const count = useCount(community, category.id)
  return (
    <Link href={routes.slug(community, category.id)} className={rowClass} data-testid="elsewhere-category">
      <span className={iconClass}>
        <CategoryGlyph categoryId={category.id} icon={category.icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-base font-semibold text-ink">{category.pluralLabel}</span>
        <span className="block min-h-5 text-sm text-slate-500">{count === null ? '' : `${count} ${count === 1 ? 'place' : 'places'}`}</span>
      </span>
      {chevron}
    </Link>
  )
}

export default function ElsewhereList({
  community,
  categories,
  query,
}: {
  community: string
  /** The categories the search named, in the guide's order. */
  categories: readonly CategoryConfig[]
  query: string
}) {
  return (
    <div className="divide-y divide-slate-200 overflow-hidden lg:rounded-xl lg:border lg:border-slate-200" data-testid="elsewhere-list">
      {categories.map((c) => (
        <CategoryRow key={c.id} community={community} category={c} />
      ))}
      <Link href={routes.ask(community, query)} className={rowClass} data-testid="elsewhere-everywhere">
        <span className={iconClass}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-5 w-5">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </span>
        <span className="min-w-0 text-base text-ink">Search everywhere for “{query}”</span>
        {chevron}
      </Link>
    </div>
  )
}
