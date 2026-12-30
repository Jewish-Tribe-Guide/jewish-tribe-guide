import { useEffect, useEffectEvent, useRef } from 'react'
import { useOptionalLocation } from '@/lib/locationContext'

// Following a listing back into view when its "I'm here" re-sorts the
// category page's list (GenericDirectory). Which place is open is the
// address's (SlugScreen), so nothing here opens or closes a row any more.

type Options = {
  scrollItemIntoViewWhenSettled: (id: string, behavior: ScrollBehavior) => () => void
}

export function useListingCards({ scrollItemIntoViewWhenSettled }: Options) {
  // A fresh closure every render: read, not depended on, so only the id
  // below re-runs the effect.
  const scrollWhenSettled = useEffectEvent((id: string, behavior: ScrollBehavior) => scrollItemIntoViewWhenSettled(id, behavior))

  // Tapping a listing's "I'm here" (see SetLocationButton) re-anchors every
  // distance to it, which — for anyone not already on Distance sort — flips
  // the whole list to Distance and reorders it. On a long list, scrolled deep
  // in, that reorder happens entirely off-screen: the visitor is left looking
  // at whatever listing now occupies the spot they were scrolled to, with no
  // sign their tap did anything. This follows the tapped listing back into
  // view once the reorder actually lands.
  //
  // anchorListingId, not the whole anchor: a typed address or a GPS fix also
  // changes anchorLabel and re-sorts, but there's no single card to return
  // to for those — this is specifically the "I tapped a listing" case.
  const anchorListingId = useOptionalLocation()?.anchorListingId ?? null
  // Skips the very first commit, which is either the initial mount (nothing
  // to follow back to yet) or a returning visitor's already-stored anchor
  // restoring — neither should yank the page to a card the visitor didn't
  // just tap.
  const anchorSettledRef = useRef(false)
  useEffect(() => {
    if (!anchorSettledRef.current) {
      anchorSettledRef.current = true
      return
    }
    if (!anchorListingId) return
    // This commit is the anchor id changing — the sortByPopular effect above
    // (and every card's own distance-label recompute) hasn't reacted to the
    // new anchorLabel yet, so the tapped card's row is still at its OLD
    // position. A fixed delay isn't reliably enough: setting an anchor also
    // stops GPS tracking and touches several other contexts upstream (see
    // setListingAnchor), and their re-renders can land a tick or two apart —
    // scrollItemIntoViewWhenSettled polls instead of guessing one.
    return scrollWhenSettled(anchorListingId, 'smooth')
  }, [anchorListingId])
}
