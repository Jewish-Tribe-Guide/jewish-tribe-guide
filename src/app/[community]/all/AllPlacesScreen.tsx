'use client'

import { NewLabel } from '@/components/NewLabel'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CategoryIcon from '@/components/CategoryIcon'
import { photoOf } from '@/components/home/PinnedPlaces'
import { useSetScreenHeader } from '@/lib/headerVisibility'
import { useActiveCommunity } from '@/lib/communityContext'
import { useAllListings } from '@/lib/useAllListings'
import { useCategories } from '@/lib/useCategories'
import { getCategoryColor } from '@/lib/categoryColor'
import { initialsOf } from '@/lib/listingRow'
import { listingSlug } from '@/lib/listingSlug'
import { routes } from '@/lib/routes'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import { placeLine, placesByLetter, placesShown } from '@/lib/allPlaces'
import { backOr } from '@/lib/backOnSite'

const TITLE = 'All places'

/** Every place, A to Z (board site-alive-dec14, F): what the home's
 *  "places" number opens. A row is the place's picture, its name, and its
 *  page and street; tapping it opens the listing. The search narrows the
 *  list by name. */
export default function AllPlacesScreen() {
  const { community } = useActiveCommunity()
  const router = useRouter()
  useSetScreenHeader(true, TITLE, backOr(() => router.push(routes.home(community.slug))))
  const listings = useAllListings()
  const categories = useCategories()
  const [typed, setTyped] = useState('')

  const byId = new Map((categories ?? []).map((c) => [c.id, c]))
  const places = listings && categories ? placesShown(listings, categories) : null
  const groups = places ? placesByLetter(places, typed) : []

  return (
    <main data-testid="all-places" className={`mx-auto w-full max-w-3xl flex-1 px-4 ${TAB_BAR_CLEARANCE} pt-5 sm:px-6 desktop:pb-12 desktop:pt-8 animate-[fadeIn_180ms_ease-out]`}>
      <div className="hidden desktop:block">
        <Link href={routes.home(community.slug)} className="mb-1.5 block text-[0.9375rem] font-bold text-primary hover:underline">
          ‹ Home
        </Link>
      </div>
      <h1 className="sr-only text-[2.125rem] font-extrabold leading-tight text-ink desktop:not-sr-only desktop:block">{TITLE}</h1>

      {places === null ? (
        <p className="mt-2 text-[0.9375rem] text-slate-600">The places couldn’t be loaded. Try again in a moment.</p>
      ) : (
        <>
          <label className="mt-1 flex h-12 items-center gap-2 rounded-xl bg-slate-100 pl-3 pr-1.5 desktop:mt-4">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-5 w-5 shrink-0 text-slate-600">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              aria-label="Find a place by name"
              placeholder="Find a place by name"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-[0.96875rem] text-ink placeholder:text-slate-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {typed && (
              <button
                type="button"
                onClick={() => setTyped('')}
                aria-label="Clear search"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-600 active:text-slate-800"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </label>
          <p data-testid="all-places-count" className="mt-3 text-[0.9375rem] text-slate-600">
            {places.length.toLocaleString('en-US')} {places.length === 1 ? 'place' : 'places'}, A to Z
          </p>
          {typed.trim() && groups.length === 0 && (
            <p className="mt-5 text-[0.9375rem] text-slate-600">No place has “{typed.trim()}” in its name.</p>
          )}
          {groups.map((g) => (
            <section key={g.letter} data-testid="all-places-letter" className="mt-5">
              <h2 className="text-[1.0625rem] font-bold tracking-tight text-ink">{g.letter}</h2>
              <ul className="mt-1">
                {g.places.map((p) => {
                  const category = byId.get(p.category)!
                  return (
                    <li key={p.id} className="border-b border-slate-100 last:border-b-0">
                      <Link
                        data-testid="all-places-row"
                        href={routes.listing(community.slug, category.id, listingSlug(p))}
                        className="flex items-center gap-3 py-2.5 hover:bg-slate-50"
                      >
                        <CategoryIcon
                          icon={category.icon}
                          categoryId={category.id}
                          iconImageUrl={photoOf(p)}
                          initials={initialsOf(p.name)}
                          shape="square"
                          color={getCategoryColor(categories, category.id)}
                          className="h-11 w-11 shrink-0 text-lg"
                          sizePx={44}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-ink">
                            <bdi>{p.name}</bdi>
                            <NewLabel item={p} className="ml-1.5" />
                          </span>
                          <span className="mt-0.5 block truncate text-[0.84375rem] text-slate-600">{placeLine(p, category.label)}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
