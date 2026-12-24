// Every search box on the site lets go when a finger drags the page, as an
// iPhone app's search does: the keyboard goes down and more of what was
// found shows, and the words stay (the user, Dec 15: "that should be
// everywhere"). One rule for the whole page rather than a hook in each box,
// so a new search box can't be missed: Add's, You's, Filters' and the
// admin's all had none.
//
// A search box is an `<input type="search">` or one whose keyboard says
// Search (`enterkeyhint="search"`). A drag that starts on the box itself
// moves the caret, and a tap isn't a drag. Inside a dialog the focus goes
// to the dialog, so a screen reader stays in it; elsewhere the box blurs.
// Module code, loaded from the root layout (BackGuardFirst).

/** How far a finger moves before it's a drag, not a tap. */
export const DRAG_PX = 10

const SEARCH_BOX = 'input[type="search"], input[enterkeyhint="search"]'

/** The search box that has the keyboard, if any. */
function searchBoxFocused(doc: Document): HTMLInputElement | null {
  const active = doc.activeElement
  return active instanceof HTMLInputElement && active.matches(SEARCH_BOX) ? active : null
}

/** The box lets go: the focus goes to its dialog, or nowhere. */
export function letGo(box: HTMLElement) {
  const dialog = box.closest<HTMLElement>('[role="dialog"]')
  if (!dialog) {
    box.blur()
    return
  }
  if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')
  dialog.focus({ preventScroll: true })
}

/** Listens on `doc` for a drag while a search box has the focus. Returns
 *  what takes the listeners off again (for tests). */
export function letGoOnDrag(doc: Document): () => void {
  let startY: number | null = null
  const start = (e: TouchEvent) => {
    const box = searchBoxFocused(doc)
    startY = box && !(e.target instanceof Node && box.contains(e.target)) ? (e.touches[0]?.clientY ?? null) : null
  }
  const move = (e: TouchEvent) => {
    const y = e.touches[0]?.clientY
    if (startY === null || y === undefined || Math.abs(y - startY) < DRAG_PX) return
    startY = null
    const box = searchBoxFocused(doc)
    if (box) letGo(box)
  }
  doc.addEventListener('touchstart', start, { passive: true, capture: true })
  doc.addEventListener('touchmove', move, { passive: true, capture: true })
  return () => {
    doc.removeEventListener('touchstart', start, { capture: true })
    doc.removeEventListener('touchmove', move, { capture: true })
  }
}

if (typeof document !== 'undefined') letGoOnDrag(document)
