'use client'

import { useEffect, useState } from 'react'
import { useSheetInAddress } from '@/components/resources/useSheetInAddress'
import dynamic from 'next/dynamic'
import { OPEN_ADD, type OpenAddDetail } from '@/lib/addHere'
import { useOptionalCommunitySlug, useContributions } from '@/lib/communityContext'
import { useCategoriesIfAny } from '@/lib/contentContext'

// The Tell us box behind the header's Tell us (HeaderAddButton), on a
// phone and a computer alike, on every screen with the header: it opens
// this box wherever the screen has no box of its own (src/lib/addHere.ts).
// A phone's Tell us floated at the bottom right here until Dec 11, when it
// moved into the header (board phone-layout-7). Every Add on the site opens this box on "Add a
// place" instead (openSiteAdd).

// Loaded on the first tap: nobody browsing pays for the box.
const TellUsSheet = dynamic(() => import('@/components/TellUsSheet'), { loading: () => null })

export default function SiteAddButton() {
  const community = useOptionalCommunitySlug()
  // In the address (?sheet=tell-us), so the phone's Back closes the box and
  // stays on the page (the user, Dec 14). A screen with a box of its own
  // names it differently, so a reload never opens two.
  const { open, setOpen } = useSheetInAddress('tell-us')
  // Opened on "Add a place" (an Add), and what's already typed in
  // "What's it called?": a search that found nothing.
  const [add, setAdd] = useState(false)
  const [query, setQuery] = useState<string | undefined>(undefined)
  // The kind of place it opens on, "Add to Food", when the Add named one
  // ("how do I add a restaurant" in search).
  const [kindId, setKindId] = useState<string | undefined>(undefined)
  const kind = useCategoriesIfAny()?.find((c) => c.id === kindId)
  // Kept on the page once opened, so it slides and fades away when closed,
  // as a listing does, instead of vanishing in one frame (the user, Oct 27).
  const [mounted, setMounted] = useState(false)
  if (open && !mounted) setMounted(true)
  // The computer's header button opens it on Tell us where the screen has
  // no box of its own; "How do I add a listing?" in the home search
  // (searchLands.ts) and its nothing-found card open it on "Add a place"
  // (openSiteAdd).
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenAddDetail>).detail
      setAdd(!!detail?.add)
      setQuery(detail?.query)
      setKindId(detail?.category)
      setOpen(true)
    }
    document.addEventListener(OPEN_ADD, onOpen)
    return () => document.removeEventListener(OPEN_ADD, onOpen)
  }, [setOpen])
  const contributions = useContributions()
  if (!community || !contributions.add) return null
  return (
    <>
      {mounted && <TellUsSheet isOpen={open} onClose={() => setOpen(false)} add={add} query={query} category={add ? kind : undefined} />}
    </>
  )
}
