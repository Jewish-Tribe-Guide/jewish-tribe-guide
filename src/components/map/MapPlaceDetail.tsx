'use client'

import { addTransitionType, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, ViewTransition, type ReactNode, type RefObject } from 'react'
import { FORWARD_SLIDE, usePlaceSlide, useUnderSlide } from '@/lib/navTransitions'
import { placeKey } from '@/lib/mapPlace'
import { markBackReveal } from '@/lib/backReveal'
import { useBackReveal } from '@/lib/useBackReveal'
import type { DirectoryResource } from '@/types'
import { resolveCapabilities, type CategoryConfig } from '@/lib/categories'
import ListingView, { type Onward } from '@/components/resources/ListingView'
import type { SearchFound } from '@/lib/askSearch'
import { scrollingAncestor } from '@/lib/scrollingAncestor'
import ListingEditBar from '@/components/resources/ListingEditBar'
import { useEditorInAddress } from '@/components/resources/useEditorInAddress'
import dynamic from 'next/dynamic'
import { ui } from '@/lib/uiConfig'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useCommunitySlug, useContributions } from '@/lib/communityContext'
import BackIconButton from '@/components/BackIconButton'
import { useAllListings } from '@/lib/listingsContext'
import { neighborhoodsFor, placeName, townsFrom } from '@/lib/places'
import UpvoteButton from '@/components/resources/UpvoteButton'

// The editor (address lookup, hours, photos) loads when editing starts, not
// with the listing, so the Map page's code stays light.
const ListingEditor = dynamic(() => import('@/components/resources/ListingEditor'), { loading: () => null })
import type { EditorStep, HostedEditor } from '@/components/resources/ListingEditor'

type Props = {
  item: DirectoryResource
  category: CategoryConfig
  color: string
  /** "Back to list", to the nearby list this place was picked from. Omitted
   *  by a category's page of a place, whose way back is its header's ‹ (or
   *  the bar over a computer's column), and by the desktop map's sidebar,
   *  whose way back is the ← in its search box. */
  onBack?: () => void
  /** What the search that opened it matched — see PlaceDetailBody's `found`. */
  found?: SearchFound | null
  /** The upvote control, under the name. The directory's sheet passes its
   *  own, wired to re-sort its list (`null` where the category has upvotes
   *  off); left out — the map — this renders a plain one, on the same gate
   *  the directory uses. A recommendation is worth giving wherever the
   *  place was found, not only where it changes a list's order (Oct 15). */
  upvote?: ReactNode
  /** Where it is, in the row's words ("Bustleton"). Left out, it's worked
   *  out from the listing; null says none. */
  place?: string | null
  /** The places nearby in the same category, after the listing: the
   *  category's sheet passes them; the map has its own nearby list. */
  onward?: Onward
  /** Drawn in the desktop column: see ListingView's `wide`. */
  wide?: boolean
  /** See ListingView's `onwardClassName`. */
  onwardClassName?: string
  /** See ListingView's `titleAs`. */
  titleAs?: 'h1' | 'h2'
  /** See ListingView's `mapTile`. */
  mapTile?: boolean
  /** Whether the editor has taken the listing's place, for a host whose
   *  own controls are about the listing (ListingColumn's back and ‹ ›). */
  onEditingChange?: (editing: boolean) => void
  /** The desktop map's sidebar, whose ← in the search box is the editor's
   *  way back (Oct 15): given, the editor's own ‹ is left out, and this
   *  hears how to step back, and whether anything typed would be lost —
   *  null when the listing is showing. */
  onEditor?: (editor: HostedEditor | null) => void
  /** With `onEditor`: the host draws the editor's title too (a phone's
   *  listing page, whose site header becomes "‹ Edit listing"), so the
   *  editor has no row of its own for it. */
  editorTitleByHost?: boolean
  /** On a phone: Edit listing slides in from the right, and the place
   *  slides back in from the left when it's left, as an app's screens do
   *  (Dec 29). */
  slides?: boolean
  /** Filled with how to open this place's editor, while it can be edited
   *  (ListingColumn's, for the page's Tell us). */
  openEditorRef?: RefObject<(() => void) | null>
  /** Where the editor's Send goes when the host pins it outside what
   *  scrolls (a phone's listing page). */
  editorSendSlot?: HTMLElement | null
}

/**
 * Full place details shown inline in the mobile map's bottom sheet — the
 * Google-Maps-style alternative to navigating away to the category
 * directory — and, since the category list stopped expanding inline, in
 * a place's own page on a phone too (ListingColumn), so a
 * listing reads the same wherever it's opened. Renders the same `PlaceDetailBody` the category directory's
 * expanded listing card does (hours, tags, badges, davening times, freeform
 * fields, caveat notes), read-only (no filter callbacks — the map has no
 * such filters of its own), plus its own header and back button, the same
 * FreshnessFooter line, and the same Edit listing / Request removal bar the
 * directory shows, as the last thing in the content. So a place reads, and
 * can be corrected and recommended, the same whether you found it here or in
 * the category directory.
 */
export default function MapPlaceDetail({ item, category, color, onBack, found, upvote, place: placeGiven, onward, wide = false, onwardClassName, titleAs, onEditingChange, onEditor, editorTitleByHost = false, editorSendSlot = null, mapTile, slides = false, openEditorRef }: Props) {
  const community = useCommunitySlug()
  const listingPath = routes.listing(community, category.id, listingSlug(item))
  // Where it is ("Rittenhouse"), on the grey line under its name. A
  // category page hands it in; the Map never did, so a listing opened
  // there read "Dairy · IKC" where the same one opened from its page read
  // "Dairy · IKC · Rittenhouse" (the user, Dec 24). Worked out here when
  // none is given, the same way (placeName), so it reads the same
  // wherever it's opened.
  const all = useAllListings()
  const place = useMemo(() => (placeGiven !== undefined ? placeGiven : placeName(item, neighborhoodsFor(community), townsFrom(all ?? [item]))), [placeGiven, item, community, all])
  // Edit swaps this whole detail view for the listing-shaped editor
  // (ListingEditor), same as the desktop listing dialog —
  // scoped to this one component, since neither sheet it lives in has a
  // separate "form view" of its own to navigate to. Returns to this same place's
  // detail (not the list) on cancel or submit. Requesting a removal is part
  // of that form (see RemovalRequest), so there's no separate Report view.
  //
  // It has an address and an entry of its own (?editing=<id>~listing), on top of
  // the listing's — so a swipe-back/browser-back out of the form lands on
  // this place's detail, not the list underneath it or off the map
  // entirely, and a reload lands on the form. Its Request removal screen is
  // a step of its own too, one more entry on top of the form's
  // (useEditorInAddress).
  // Named in the address the way the place is (mapPlace.ts), not by its
  // long id.
  const formHistory = useEditorInAddress(true, placeKey(item), item.id)
  const { formOpen, removalOpen, stepBack, closeForm, changeRemovalOpen } = formHistory
  // Where `slides` is asked for (a phone): the editor comes in from the
  // right by the browser's own page transition, the place leaving to the
  // left, as a place comes in over its list; and the place slides back in
  // when the editor's ‹ uncovers it (backReveal.ts).
  const editorSlide = usePlaceSlide(slides)
  const placeSlide = useUnderSlide(slides)
  const placeReturn = useBackReveal(!formOpen)
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null)
  // Whether the editor holds anything typed and not yet sent.
  const [changed, setChanged] = useState(false)
  const openForm = (mode: 'edit') => {
    setChanged(false)
    if (!slides) return formHistory.openForm(mode)
    // Opening it is the page's own change, not a link's, so what's drawn
    // is changed inside a transition and named here, as React has it. Only
    // that: with the address's move inside it too, the editor waited on
    // the move, and on the Map never came (Dec 30).
    formHistory.openForm(mode, (change) =>
      startTransition(() => {
        addTransitionType(FORWARD_SLIDE)
        change()
      }),
    )
  }
  // A row of the editor open (or a minyan, a person in one): Back closes
  // that, not the editor.
  const [editorStep, setEditorStep] = useState<EditorStep | null>(null)
  const back = () => {
    if (editorStep) return editorStep.back()
    // Out of the editor, to the place: it slides back in.
    if (slides && !removalOpen) markBackReveal()
    stepBack()
  }
  // Handed to a host that draws the back itself: a function that stays
  // the same, calling whichever back is current.
  const backRef = useRef(back)
  useLayoutEffect(() => {
    backRef.current = back
  })
  const hostedBack = useCallback(() => backRef.current(), [])
  // Out of a row or Request removal, a step inside the edit; from the
  // edit itself, the listing.
  const backLabel = editorStep || removalOpen ? 'Back' : 'Back to listing'
  // As the editor's own title says it (and Edit listing's sheet).
  const editorTitle = editorStep?.title ?? (removalOpen ? `Ask to remove ${item.name}` : 'Edit listing')
  useEffect(() => {
    if (!onEditor) return
    onEditor(formOpen ? { back: hostedBack, label: backLabel, changed, title: editorTitle } : null)
  }, [onEditor, formOpen, hostedBack, backLabel, changed, editorTitle])
  useEffect(() => () => onEditor?.(null), [onEditor])
  // Opening or closing the form swaps everything inside the parent's scroll
  // region, and that region stays mounted, so it would keep its offset: the
  // bar is the LAST thing in the listing, so the form typically opened
  // scrolled to the bottom, its Back and title out of view. A layout effect,
  // so the wrong offset never paints.
  const rootRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const region = scrollingAncestor(rootRef.current)
    if (region) region.scrollTop = 0
  }, [formOpen])
  useEffect(() => {
    onEditingChange?.(formOpen !== null)
  }, [formOpen, onEditingChange])
  const caps = resolveCapabilities(category.capabilities)
  const contributions = useContributions()
  const canEdit = contributions.edit && caps.edit
  const openFormRef = useRef(openForm)
  useLayoutEffect(() => {
    openFormRef.current = openForm
  })
  useEffect(() => {
    if (!openEditorRef) return
    openEditorRef.current = canEdit ? () => openFormRef.current('edit') : null
    return () => {
      openEditorRef.current = null
    }
  }, [openEditorRef, canEdit])
  const shownUpvote =
    upvote !== undefined
      ? upvote
      : category.upvotesEnabled && ui.upvotes
        ? <UpvoteButton name={item.name} resourceId={item.id} count={item.upvotes ?? 0} />
        : null

  if (formOpen) {
    return (
      // Keyed apart from the place's own view below, so one is taken out
      // and the other put in, which is what a transition slides.
      <ViewTransition key="editor" {...editorSlide}>
      <div ref={rootRef} data-testid="place-editor">
        {/* A chevron alone (BackIconButton) rather than naming a
            destination: unlike "Back to list", which really does go to a
            different screen, this returns to the same place you were
            already on. The editor's title goes
            in the middle of the same row, as it does between the desktop
            dialog's Back and Close; the empty third column keeps it
            centred. Left out where the host draws the back (onEditor):
            the desktop sidebar's ← in its search box, one arrow on screen
            and always in the same place (Oct 15). */}
        {/* The host's header shows the title; this is the screen's heading
            for a screen reader, which the header's Back button isn't. */}
        {editorTitleByHost && <h1 className="sr-only">{editorTitle}</h1>}
        {!editorTitleByHost && (
          <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <span>{!onEditor && <BackIconButton onClick={back} />}</span>
            <div ref={setTitleSlot} className="min-w-0 text-center text-base" />
          </div>
        )}
        <ListingEditor
          item={item}
          category={category}
          onClose={closeForm}
          titleSlot={titleSlot}
          sendSlot={editorSendSlot}
          removalOpen={removalOpen}
          onRemovalOpenChange={changeRemovalOpen}
          onStep={setEditorStep}
          onHasChanges={setChanged}
        />
      </div>
      </ViewTransition>
    )
  }

  return (
    <ViewTransition key="place" {...placeSlide}>
    <div ref={rootRef} data-testid="place-view" className={`space-y-4 pb-2 ${placeReturn.className ?? ''}`} onAnimationEnd={placeReturn.onAnimationEnd}>
      {/* The chevron alone (Oct 15), in the top-left spot the editor's ‹
          takes, rather than "‹ Back to list" in words; screen readers
          still hear where it goes. */}
      {onBack && (
        <div>
          <BackIconButton label="Back to list" onClick={onBack} />
        </div>
      )}
      <ListingView
        item={item}
        category={category}
        color={color}
        place={place}
        found={found}
        path={listingPath}
        onward={onward}
        upvote={shownUpvote}
        wide={wide}
        onwardClassName={onwardClassName}
        titleAs={titleAs}
        mapTile={mapTile}
        foot={
          // Edit listing, rendered only where the listing can be edited
          // (ListingEditBar). Asking to remove it is under the edit's Send.
          <ListingEditBar onEdit={canEdit ? () => openForm('edit') : undefined} />
        }
      />
    </div>
    </ViewTransition>
  )
}
