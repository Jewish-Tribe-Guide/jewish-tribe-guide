/** The colour rule (the user, Dec 12): blue is for a link or the one main
 *  button. What's chosen (a chip, a switch, an option) is filled with the
 *  words' own colour, black in light mode and white in dark, like the
 *  Cards/List switch, its words in the page's colour. Plain `text-white`
 *  would stay white in dark mode (globals.css), so the words take
 *  `--color-white`, which turns dark there.
 *  In dark mode, `chosen` makes it Apple's raised grey with white words
 *  instead (globals.css): a white pill on the dark sheet was the brightest
 *  thing on it (the user, Dec 13: "choosing something in filter on dark
 *  mode looks weird"). */
export const CHOSEN = 'chosen bg-ink text-(--color-white)'
