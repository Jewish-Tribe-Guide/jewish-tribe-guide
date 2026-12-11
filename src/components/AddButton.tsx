'use client'

import { MessageIcon } from '@/components/icons'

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
 *  Since Dec 11 a phone's Tell us is in the header (board phone-layout-7),
 *  and this one shows only over an open listing's sheet (board L2), which
 *  covers the header. It sits above the sheet and stays put: the page
 *  under the sheet doesn't scroll. */
export function AddButton({ onClick, phoneOnly = false, overSheet = false }: { onClick: () => void; phoneOnly?: boolean; overSheet?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="tell-us-button"
      className={`fixed right-4 bottom-[calc(var(--tab-bar-top)+1rem)] desktop:bottom-6 ${overSheet ? 'z-[60]' : 'z-40'} ${phoneOnly ? 'flex desktop:hidden' : 'flex'} h-[52px] items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-base font-extrabold whitespace-nowrap text-white shadow-[0_6px_16px_rgba(29,78,216,0.35)] hover:bg-primary-dark cursor-pointer active:scale-95 transition-[scale] duration-200 motion-reduce:transition-none`}
    >
      <MessageIcon className="h-[22px] w-[22px] shrink-0" />
      Tell us
    </button>
  )
}
