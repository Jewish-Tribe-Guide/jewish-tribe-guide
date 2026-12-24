// The names an approved change dates a listing with (details.confirmedFrom):
// an authority says "Confirmed by Keystone-K, Oct 12", Google "Checked with
// Google, Oct 12" (FreshnessFooter's datedBy). Their own module, so the
// listing's date line doesn't pull the watches into the browser.
export const KEYSTONE_NAME = 'Keystone-K'
export const GOOGLE = 'Google'

/** What a place's own website gave (listingPageRun.ts): "From their website,
 *  checked Dec 16". Not "Confirmed by <shul>": only a person confirms
 *  (the user, Dec 16; AI rule 5). Before Dec 16 the read was named for the
 *  place, and a date still carrying that says so until the next read. */
export const THEIR_WEBSITE = 'their website'
