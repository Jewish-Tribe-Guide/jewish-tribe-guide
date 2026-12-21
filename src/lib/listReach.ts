/** How far ahead a shul's list of minyanim can reach, in days from today:
 *  a festival that is on by its seventh day runs on to its last (Dec 21,
 *  "one list through the holiday"). Sukkos starting on the seventh day
 *  runs through Simchas Torah, 15 dates. The calendar (zmanim.ts) is asked
 *  this far, so the list knows each of those days. */
export const LIST_REACH_DAYS = 16
