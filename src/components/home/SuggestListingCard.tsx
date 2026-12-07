'use client'

import { requestTellUs } from '@/lib/addHere'
import { MessageIcon } from '@/components/icons'
import { HOME_CARD_OUTLINE, LIFT_ON_HOVER, SIGN_OFF_BUTTON, SIGN_OFF_CARD, SIGN_OFF_EYEBROW, SIGN_OFF_HEADING, SIGN_OFF_LINE } from './AnswerCard'

// ── Suggest a Listing, on its own after the map (board G5b, Nov 11) ─────────
// The turn from using the guide to adding to it, so it stands alone rather
// than sharing a row with the times: a heading, one line and one button,
// with no photo (the user: "maybe the davening times and candles and stuff
// don't need pictures"). The button opens the same picker as the "+ Add"
// button: since tracker 115 that is Tell us, the one way in (its "Add a
// place yourself" is where the kind is chosen; ContributePicker is gone). The whole card
// lifts on hover and opens it, like the other computer-home cards (Nov 14);
// the button stays for the keyboard.
/** Since board D5 A (the user, Dec 6) it's a Tell us card: the header
 *  pill's word and icon, the footer's "Know something we don't?", and a
 *  line naming all three things Tell us takes (adding, fixing, what you
 *  think of the site), so it reads as "tell us anything".
 *
 *  `line={false}`: the eyebrow, heading and button alone (What changed's
 *  side card, board W11). The eyebrow was "Kept up by the community",
 *  which the computer home's trust band already says; it's the card's job
 *  now, as Stay in the Loop's beside it is "Email updates" (the user,
 *  Nov 16). */
export default function SuggestListingCard({ line = true }: { line?: boolean } = {}) {
  return (
    // Board W7l (the user, Nov 15): quieter than it was, so the map above
    // stays the bigger thing and this reads as the page's sign-off: a small
    // heading and a small button, beside the words once the card is 540px
    // wide, under them below that (sized by its own width, not the
    // window's, Nov 12).
    <div className="@container h-full">
    <div
      data-testid="home-suggest"
      onClick={requestTellUs}
      className={`${SIGN_OFF_CARD} ${LIFT_ON_HOVER} cursor-pointer ${HOME_CARD_OUTLINE}`}>
      <div className="min-w-0 @[540px]:flex-1">
        <p className={SIGN_OFF_EYEBROW}>Tell us</p>
        <h3 className={SIGN_OFF_HEADING}>Know something we don’t?</h3>
        {line && <p className={SIGN_OFF_LINE}>Add a place, fix one that’s wrong, or tell us what you think of the site. A person reads every one.</p>}
      </div>
      <button
        type="button"
        // Its click reaches the card's, which opens Tell us once.
        className={`${SIGN_OFF_BUTTON} gap-[7px]`}
      >
        <MessageIcon className="h-4 w-4 shrink-0" />
        Tell us
      </button>
    </div>
    </div>
  )
}
