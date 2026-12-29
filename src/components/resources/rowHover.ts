/** How a row of places answers the mouse, wherever places are listed: the
 *  whole row tints, a little darker while pressed, and the name stays as
 *  it is. A category page's rows and the Map's list share it, so they
 *  can't drift apart again: until Dec 28 the Map's rows turned the name
 *  blue and left the row white (the user: "the map sheet seems to do a
 *  different hover than the category landing pages"). */
export const ROW_HOVER = 'hover:bg-slate-50 data-pressed:bg-slate-100 [@media(hover:hover)]:active:bg-slate-100 transition-colors duration-200 ease-out'
