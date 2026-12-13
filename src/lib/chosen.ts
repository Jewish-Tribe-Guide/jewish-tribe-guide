/** The colour rule (the user, Dec 12): blue is for a link or the one main
 *  button. What's chosen (a chip, a switch, an option) is filled with the
 *  words' own colour, black in light mode and white in dark, like the
 *  Cards/List switch, its words in the page's colour. Plain `text-white`
 *  would stay white in dark mode (globals.css), so the words take
 *  `--color-white`, which turns dark there. */
export const CHOSEN = 'bg-ink text-(--color-white)'
