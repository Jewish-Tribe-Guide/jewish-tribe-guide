// Whether the browser's Back would land on a page of this site: a ‹ goes
// back, as an app's does, when it would, and up to the screen above when it
// wouldn't (a listing opened from a WhatsApp link, or from Google in the
// same tab), rather than leaving the site or doing nothing (Dec 14).
//
// The Navigation API answers it outright: its entries are this site's only,
// so canGoBack is false when the entry behind is another site's or there is
// none. Where it's missing (Safari before 26), the entry behind is ours if
// this page has moved since it loaded (history grew), or if the page was
// opened from one of ours. history.length is read as the module loads, from
// the root layout (BackGuardFirst), before any move.

type NavigationLike = { canGoBack?: boolean }

const lengthAtLoad = typeof window !== 'undefined' ? window.history.length : 0

export function canGoBackOnSite(env: {
  navigation?: NavigationLike
  historyLength: number
  lengthAtLoad: number
  referrer: string
  origin: string
} = {
  navigation: (globalThis as { navigation?: NavigationLike }).navigation,
  historyLength: window.history.length,
  lengthAtLoad,
  referrer: document.referrer,
  origin: window.location.origin,
}): boolean {
  if (typeof env.navigation?.canGoBack === 'boolean') return env.navigation.canGoBack
  if (env.historyLength <= 1) return false
  if (env.historyLength > env.lengthAtLoad) return true
  try {
    return !!env.referrer && new URL(env.referrer).origin === env.origin
  } catch {
    return false
  }
}

type NavigationEntries = { currentEntry?: { index: number } | null; entries?: () => { url: string | null }[] }

/** Whether the entry behind this one is `path` (its search aside): a
 *  place's way back to its list is the browser's Back when the list is
 *  what Back would show, and a move to the list when it isn't. The
 *  Navigation API says outright; where it's missing (Safari before 26.2)
 *  `otherwise` answers, which is what the caller remembers of how it got
 *  here. */
export function entryBehindIs(path: string, otherwise: boolean, nav: NavigationEntries | undefined = (globalThis as { navigation?: NavigationEntries }).navigation): boolean {
  const at = nav?.currentEntry?.index
  if (!nav?.entries || typeof at !== 'number') return otherwise
  const url = nav.entries()[at - 1]?.url
  if (!url) return false
  try {
    return new URL(url).pathname === path
  } catch {
    return false
  }
}

/** A screen's ‹: back when the entry behind is ours, else `up` (Dec 14,
 *  the user: Validated today's ‹ "didn't go back"). Every page-level ‹
 *  uses it; a step inside a screen (an editor's, Add's) keeps its own. */
/** `before`: run just before a real Back, for what has to be said ahead
 *  of it (the home's slide back in). */
export function backOr(up: () => void, before?: () => void): () => void {
  return () => {
    if (canGoBackOnSite()) {
      before?.()
      window.history.back()
    } else up()
  }
}

// Where this page load began, and whether the visitor came to it from
// outside the site (a shared link, a search, a typed address). Read as the
// module loads, before any move, as lengthAtLoad is.
const landing: { path: string; fromOutside: boolean } | null = (() => {
  if (typeof window === 'undefined') return null
  try {
    return { path: window.location.pathname, fromOutside: !canGoBackOnSite() }
  } catch {
    return null
  }
})()

/** True on the page a visitor landed on from outside the site, and only
 *  there: a place opened from a WhatsApp link names the guide above its
 *  title, so they know where they are; reached from inside, it doesn't
 *  (the user, Dec 15). Before the page has loaded (the server's render) it
 *  says yes, since that is the render a link's visitor sees first. */
export function landedFromOutside(
  path: string | null = typeof window === 'undefined' ? null : window.location.pathname,
  at: { path: string; fromOutside: boolean } | null = landing,
): boolean {
  if (path === null || at === null) return true
  return at.fromOutside && path === at.path
}
