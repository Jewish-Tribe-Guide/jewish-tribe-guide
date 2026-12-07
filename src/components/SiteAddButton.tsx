'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { AddButton } from '@/components/AddButton'
import { OPEN_ADD, type OpenAddDetail } from '@/lib/addHere'
import { useCategories } from '@/lib/useCategories'
import { useOptionalCommunitySlug, useContributions } from '@/lib/communityContext'

// A phone's "Tell us" on every screen but the Map (tracker 115, board P1).
// Opens the Tell us box. A category page has its own, opening the same
// box with its category known. On a computer it's the header's
// (HeaderAddButton, board D1), on every screen with the header, the Map
// included: it opens this box wherever the screen has no box of its own
// (src/lib/addHere.ts). Every Add on the site opens this box on "Add a
// place" instead (openSiteAdd).

// Loaded on the first tap: nobody browsing pays for the box.
const TellUsSheet = dynamic(() => import('@/components/TellUsSheet'), { loading: () => null })

/** Screens without this Tell us: the Map, a category page or a listing (their
 *  own, an eruv page's too), and the site's own pages (Feedback, About,
 *  Privacy). */
export function showsSiteAdd(pathname: string, community: string, categoryIds: readonly string[]): boolean {
  const parts = pathname.split('/').filter(Boolean)
  if (parts[0] !== community) return false
  const screen = parts[1]
  if (!screen) return true
  if (['map', 'feedback', 'about', 'privacy'].includes(screen)) return false
  if (categoryIds.includes(screen)) return false
  return true
}

export default function SiteAddButton() {
  const pathname = usePathname() ?? ''
  const community = useOptionalCommunitySlug()
  const categories = useCategories()
  const [open, setOpen] = useState(false)
  // Opened on "Add a place" (an Add), and what's already typed in
  // "What's it called?": a search that found nothing.
  const [add, setAdd] = useState(false)
  const [query, setQuery] = useState<string | undefined>(undefined)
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
      setOpen(true)
    }
    document.addEventListener(OPEN_ADD, onOpen)
    return () => document.removeEventListener(OPEN_ADD, onOpen)
  }, [])
  const contributions = useContributions()
  if (!community || !contributions.add) return null
  const shows = showsSiteAdd(pathname, community, (categories ?? []).map((c) => c.id))
  return (
    <>
      {shows && (
        <AddButton
          phoneOnly
          onClick={() => {
            setAdd(false)
            setQuery(undefined)
            setOpen(true)
          }}
        />
      )}
      {mounted && <TellUsSheet isOpen={open} onClose={() => setOpen(false)} add={add} query={query} />}
    </>
  )
}
