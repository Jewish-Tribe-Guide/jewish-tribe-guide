// To do's "Set up your guide" (the admin redesign's board "Setup"): what a
// new community's guide needs before it's ready, each ticked off by what's
// actually saved, never by a box someone checks. Shown on To do until all
// are done, then never again; the nav's count takes in the ones left.
//
// Changed Nov 25 (the user, after New community was rebuilt): the name is
// chosen when the community is made, so the first step is the logo alone;
// "The home page's words" went (the phone home has no big line, the
// computer's has no line under it, and New community writes the big line
// from the city). A second admin is last: they may all have been added
// when the community was made. The community email step (board E1, a Gmail
// to make) went with the Gmail on Nov 29: every community has the site's
// own address from the start. The board's "Kosher lists
// to watch" is still left out: a new community has no way to add one yet.

/** What's saved, as GET /api/admin/setup reads it. */
export type SetupState = {
  /** The header has a logo. */
  logo: boolean
  /** How many can sign in to this community's admin. */
  admins: number
  /** Categories, and places on the site in any of them. */
  categories: number
  places: number
  /** Done was pressed on Choose your categories. */
  chosen?: boolean
  /** Places the finder found, waiting in Add places (citySetup.ts). */
  found?: number
  /** It is still looking. */
  finding?: boolean
  /** It has looked, and finished. */
  looked?: boolean
  /** The city it looks in. */
  city?: string
}

export type SetupStep = { key: string; name: string; line: string; href: string; done: boolean; /** The site is working on it now. */ busy?: boolean }

// Says it is looking, and says when it has finished (the owner, Dec 31, on
// the first live city: "it's also not clear to me when it's finished").
function foundLine(s: SetupState): string {
  if (s.finding) return `Finding places${s.city ? ` in ${s.city}` : ''}${s.found ? ` · ${s.found} so far` : ''}`
  const line = s.found ? `${s.found} found, ready to add` : 'Add the first ones'
  return s.looked ? `Finished looking · ${line}` : line
}

// Dec 31 (boards W1-W5): "Your first category" became two. Categories are
// chosen from the ready-made ones, and what the site found for the city
// waits in Add places, with adding your own.
export function setupSteps(s: SetupState, base: string): SetupStep[] {
  return [
    {
      key: 'categories',
      name: 'Choose your categories',
      line: s.categories ? `${s.categories} ${s.categories === 1 ? 'category' : 'categories'} on` : 'What your guide lists',
      href: `${base}/setup/categories`,
      // One with places in it has its categories, whoever chose them.
      done: s.categories > 0 && (!!s.chosen || s.places > 0),
    },
    {
      key: 'places',
      name: 'Add places',
      line: foundLine(s),
      href: `${base}/setup/places`,
      done: s.places > 0 && !s.found && !s.finding,
      busy: !!s.finding,
    },
    { key: 'logo', name: 'Your logo', line: 'At the top of every page', href: `${base}/home`, done: s.logo },
    { key: 'admins', name: 'A second admin', line: 'Someone to share the deciding', href: `${base}/team`, done: s.admins >= 2 },
  ]
}

/** How many are left; 0 once the guide is set up. */
export function setupLeft(s: SetupState | null): number {
  return s ? setupSteps(s, '').filter((step) => !step.done).length : 0
}
