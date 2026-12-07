/** The examples the empty Tell us box rotates through (board P2): one of
 *  each thing it's for, a place closing, a new place, a schedule, and
 *  something about the site itself. */
export const TELL_US_EXAMPLES = ['Mama’s Pizza closed for good', 'A new bakery opened on Castor Ave', 'paste a shul’s Shabbos times', 'The map is hard to use on my phone'] as const

/** The box's line inside it, when it was opened for something the site
 *  reads: a shul's times or a menu, saying what to paste and what the site
 *  does with it (Oct 16). The place's own name where there is one. No word
 *  "AI". Otherwise none: Tell us rotates its own examples (board P2,
 *  tracker 115, which replaced Oct 10's "no examples").
 *
 *  `times`: a shul's this-week schedule, or the Minyanim view. `menu`: "Add
 *  their menu" on a place with no dishes. `about`: the listing it's about. */
export function tellUsPlaceholder({ times = false, menu = false, about }: { times?: boolean; menu?: boolean; about?: { name: string } } = {}): string | undefined {
  if (menu) return 'Paste their menu or a link to it, or add photos of it. We’ll try to read the main dishes off it, for you to check.'
  if (times) {
    const whose = about ? `${about.name}’s` : 'a shul’s'
    return `Paste ${whose} email or newsletter for this week, or add a photo of it. We’ll try to read the times off it, for you to check.`
  }
  // Otherwise the box shows its own examples (TELL_US_EXAMPLES).
  return undefined
}
