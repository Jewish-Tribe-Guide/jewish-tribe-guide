/** The one button that sends what you've written, floating under the
 *  desktop dialog or ending the content on a phone: the editor's
 *  "Send N changes". Shared so the editor's screens can't drift. */
export const SUBMIT_PILL =
  'w-full cursor-pointer rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none'

/** A removal request's confirm: the same pill, red. It was blue like Send
 *  (a request, reviewed before anything changes) until the user, Nov 30,
 *  preferred board G1's red ("the coloring is better too"): it is the one
 *  button that asks to take something away, as the red bin that opens it. */
export const REMOVE_PILL = SUBMIT_PILL.replace('bg-primary', 'bg-red-600').replace('hover:bg-primary/90', 'hover:bg-red-700')

/** "Ask to remove it", under Edit listing's Send (board E6, Dec 6): the
 *  same pill, outlined red, so Send stays the one that's filled. */
export const ASK_REMOVE_PILL =
  'w-full cursor-pointer rounded-full border border-red-300 bg-white px-5 py-3 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50'
