'use client'

import { useEffect, useState } from 'react'
import { MessageIcon } from '@/components/icons'
import { useScrollShowHide } from '@/lib/headerVisibility'
import { useMeasuredIsMobile } from '@/lib/useIsMobile'

/** Within this many pixels of the end of the page counts as the end. */
const END_SLACK = 24

/** Whether the page is scrolled to its end (or too short to scroll). */
export function atPageEnd(y: number, viewport: number, page: number, slack = END_SLACK): boolean {
  return y + viewport >= page - slack
}

function useAtPageEnd(enabled: boolean): boolean {
  const [atEnd, setAtEnd] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const check = () => setAtEnd(atPageEnd(window.scrollY, window.innerHeight, document.documentElement.scrollHeight))
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [enabled])
  return atEnd
}

/** The floating "Tell us", bottom right, on a phone: the site's own and
 *  each category page's (tracker 115, board P1). A blue pill with a speech
 *  bubble and its words, the colour of every Send, so it reads as the main
 *  thing you can do. It opens the Tell us box: one box for a change, a new
 *  place or anything else, and "Add a place yourself" under it. It was a
 *  round "+" that opened "Add or update" until Dec 6.
 *
 *  A computer has no floating button: "Tell us" is in the header
 *  (HeaderAddButton, board D1), so `phoneOnly` hides this one there.
 *
 *  On a phone it goes while you scroll down and comes back as you scroll
 *  up, with the header (useScrollShowHide), and at the end of the page,
 *  where nothing is under it. It sat over half a tile in the home's
 *  right-hand column, and a tap there opened Add (the user, Nov 24: "Hide
 *  while scrolling"). */
export function AddButton({ onClick, phoneOnly = false, overSheet = false }: { onClick: () => void; phoneOnly?: boolean; overSheet?: boolean }) {
  const phone = useMeasuredIsMobile() === true
  const shown = useScrollShowHide(phone)
  const atEnd = useAtPageEnd(phone)
  // Over an open listing's sheet (board L2) it sits above the sheet, and
  // stays put: the page under the sheet doesn't scroll.
  const hidden = phone && !overSheet && !shown && !atEnd
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="tell-us-button"
      data-hidden={hidden || undefined}
      className={`fixed right-4 bottom-[calc(3.75rem+env(safe-area-inset-bottom)+1rem)] desktop:bottom-6 ${overSheet ? 'z-[60]' : 'z-40'} ${phoneOnly ? 'flex desktop:hidden' : 'flex'} h-[52px] items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-base font-extrabold whitespace-nowrap text-white shadow-[0_6px_16px_rgba(29,78,216,0.35)] hover:bg-primary-dark cursor-pointer active:scale-95 transition-[translate,scale,opacity,visibility] duration-200 motion-reduce:transition-none ${hidden ? 'invisible translate-y-4 opacity-0' : ''}`}
    >
      <MessageIcon className="h-[22px] w-[22px] shrink-0" />
      Tell us
    </button>
  )
}
