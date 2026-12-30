// A link that asks to edit a place: /philly/grocery/goldi-a1b2c3?form=edit
// (and ?form=report, to ask for its removal). It goes to the place's own
// editor, `?editing=goldi-a1b2c3~listing`, the one editor a place has: the
// place's page turned into its form, where Edit listing on the page goes.
//
// Until Dec 30 such a link opened a second editor over the place instead, a
// half sheet on a phone and a dialog on a computer, holding the same form
// (the owner: "is this an easy fix?"). Nothing on the site makes these
// links any more; they are in old bookmarks, messages and the admin's
// older reports. Sent on by the proxy, before anything is drawn, like a
// place's other older addresses (bareListingLink.ts). The older still
// `/philly/grocery?form=edit&item=<id>` reaches here by that file's hop.

const SCREEN: Record<string, string> = { edit: 'listing', report: 'removal' }

/** Where an edit link goes, as a path and search; null for any other
 *  address. `pathname` is a place's own: /<community>/<category>/<place>. */
export function editLinkTarget(pathname: string, search: URLSearchParams): string | null {
  const screen = SCREEN[search.get('form') ?? '']
  const parts = pathname.split('/')
  if (!screen || parts.length !== 4 || parts[0] !== '' || parts.slice(1).some((p) => !p)) return null
  const rest = new URLSearchParams(search)
  rest.delete('form')
  // As useEditorInAddress writes it: the place as its address names it,
  // then the screen.
  rest.set('editing', `${decodeURIComponent(parts[3])}~${screen}`)
  return `${pathname}?${rest}`
}
