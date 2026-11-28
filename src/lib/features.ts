// Features that are built but held back from the live site. Nothing is
// deleted; each switch turns its feature back on everywhere it shows.
//
// Read at render time (features.formsTab), never copied into a module-level
// constant, so a test can turn one on or off.
//
// The Today home (step 6), held back here from Oct 13, was removed Nov 28
// (the user: "I'm not sure we really need today with the rest of the
// things we have"). Its Right now, candles card and Shabbos shopping stay
// on the home.

type Features = {
  /** Site's Forms tab (the user, Oct 31: hidden for now). Its page still
   *  answers at its address, and a form already published stays live. */
  formsTab: boolean
}

export const features: Features = {
  formsTab: false,
}
