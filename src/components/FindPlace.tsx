'use client'

import { useId, useRef, useState } from 'react'
import type { DirectoryResource } from '@/types'
import AddressInput, { SuggestionTag, type PlaceSelectResult } from '@/components/intake/AddressInput'

// "Add to <page>" (board S2, Dec 6): "What's it called?", once the kind
// of place is known. One search for adding and editing alike: the guide's own listings by name, and Google's places, the ones the
// guide already has marked "Already in the guide". A place the guide has
// opens its edit; a new one, the add form filled in from Google; Next, the
// add form with the name typed.

const nameKey = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** The guide's listings whose name has a word starting with each word
 *  typed: "trader j" is Trader Joe's, "joes" is too. */
export function guideMatches(listings: readonly DirectoryResource[], typed: string, max = 5): DirectoryResource[] {
  const words = nameKey(typed).split(' ').filter(Boolean)
  if (words.length === 0 || nameKey(typed).length < 2) return []
  return listings.filter((l) => {
    const name = nameKey(l.name).split(' ')
    return words.every((w) => name.some((n) => n.startsWith(w)))
  }).slice(0, max)
}

export default function FindPlace({
  listings,
  initialQuery = '',
  onListing,
  onPlace,
  onBlank,
  onTyped,
  label = 'Name or address',
}: {
  /** The guide's listings, to find and mark; null while they load. */
  listings: DirectoryResource[] | null
  /** Already searched for: the name the message reader found, or what a
   *  search that found nothing was for. */
  initialQuery?: string
  onListing: (listing: DirectoryResource) => void
  onPlace: (place: PlaceSelectResult, address: string, coords: { lat: number; lng: number } | null) => void
  /** Filling it in by hand, with what was typed. */
  onBlank: (typed: string) => void
  /** Each change to what's typed, for a host that keeps it past this
   *  screen (Back from the form comes back to it). */
  onTyped?: (typed: string) => void
  /** What the search is labelled: "What’s it called?" when adding. */
  label?: string
}) {
  const id = useId()
  const [typed, setTyped] = useState(initialQuery)
  // A pick reports its address and map point just before the place itself.
  const picked = useRef<{ address: string; coords: { lat: number; lng: number } | null }>({ address: '', coords: null })
  const byPlace = new Map((listings ?? []).filter((l) => typeof l.placeId === 'string' && l.placeId).map((l) => [l.placeId as string, l]))
  const matches = guideMatches(listings ?? [], typed)
  // One list (Nov 27, board R3b): the guide's places first, then Google's,
  // a Google place the guide has once, as ours, then filling it in.
  const listed = new Set(matches.map((l) => l.id))
  const name = typed.trim()
  const row = 'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50'

  return (
    <div className="flex min-h-[320px] flex-col gap-3" data-testid="find-place">
      <div className="flex-1">
        <label htmlFor={id} className="block pt-2 pb-2 text-[0.9375rem] font-extrabold text-slate-900">
          {label}
        </label>
        <AddressInput
          id={id}
          autoFocus
          value={typed}
          onChange={(v) => {
            picked.current.address = v
            setTyped(v)
            onTyped?.(v)
          }}
          onCoords={(c) => {
            picked.current.coords = c
          }}
          onPlaceSelect={(place) => {
            const inGuide = byPlace.get(place.placeId)
            if (inGuide) onListing(inGuide)
            else onPlace(place, picked.current.address, picked.current.coords)
          }}
          placeholder="Search by name or address…"
          suggestionNote={(placeId) => (byPlace.has(placeId) ? 'In the guide' : null)}
          hideSuggestion={(placeId) => listed.has(byPlace.get(placeId)?.id ?? '')}
          inlineSuggestions
          searchOnMount
          listBefore={
            matches.length > 0 &&
            matches.map((l) => (
              <button key={l.id} type="button" onClick={() => onListing(l)} className={row} data-testid="in-guide">
                <span className="min-w-0 flex-1">
                  <span className="block text-slate-900">{l.name}</span>
                  <span className="block text-xs text-slate-400">{l.address ? l.address.split(',')[0] : 'No address'}</span>
                </span>
                <SuggestionTag>In the guide</SuggestionTag>
              </button>
            ))
          }
        />
      </div>
      {/* Not in the guide or on Google, or not looked for: the form, with
          the name typed (board S2). */}
      <button
        type="button"
        disabled={!name}
        onClick={() => onBlank(name)}
        className="h-[52px] w-full cursor-pointer rounded-full bg-primary px-4 text-[1rem] font-bold text-white hover:bg-primary-dark disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-500"
      >
        Next
      </button>
    </div>
  )
}
