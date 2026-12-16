'use client'

// The computer home's card looks, still used by the category tiles and
// the Suggest a listing card on What changed.

/** The outline every white card on the computer home carries all the time
 *  (board J1b, the user, Nov 11): a quiet grey line, so each card reads as
 *  its own box. It used to show only on hover, in blue. The photo tiles
 *  have none: the picture is their edge. */
export const HOME_CARD_OUTLINE = 'ring-1 ring-slate-300'

/** The lift every computer-home card without a chevron shares on hover:
 *  it rises, and its outline turns blue. */
export const LIFT_ON_HOVER =
  'transition-[box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(15,23,42,0.10)] hover:ring-[1.5px] hover:ring-primary'
/** The same, for a picture inside a link that also holds its name (the
 *  computer's Explore tiles, board W2c, Nov 15): the pointer anywhere on
 *  the tile lifts the picture. Spelled out so Tailwind sees the classes;
 *  homeCardOutline.test keeps it LIFT_ON_HOVER's twin. */
export const LIFT_ON_GROUP_HOVER =
  'transition-[box-shadow,transform] duration-150 group-hover:-translate-y-0.5 group-hover:shadow-[0_10px_24px_rgba(15,23,42,0.10)] group-hover:ring-[1.5px] group-hover:ring-primary'

/** The page's sign-off cards, Suggest a listing and Stay in the Loop (board
 *  W7l): white, outlined, words and their one control side by side once
 *  the card is 540px wide, stacked under that. Needs an `@container`
 *  parent; reads the card's width, never the window's. */
export const SIGN_OFF_CARD = 'flex h-full flex-col items-start gap-4 rounded-2xl bg-white px-7 py-6 @[540px]:flex-row @[540px]:items-center @[540px]:gap-5'
export const SIGN_OFF_EYEBROW = 'text-[0.8125rem] font-semibold text-slate-500'
export const SIGN_OFF_HEADING = 'mt-1.5 text-[1.3125rem] font-extrabold leading-tight text-ink'
export const SIGN_OFF_LINE = 'mt-1 text-[0.90625rem] text-slate-600'
export const SIGN_OFF_BUTTON =
  'inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full bg-primary px-[18px] text-[0.90625rem] font-bold text-white transition-colors hover:bg-primary-dark disabled:opacity-60'
