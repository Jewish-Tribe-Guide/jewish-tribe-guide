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

/** A screen's ‹: back when the entry behind is ours, else `up` (Dec 14,
 *  the user: Validated today's ‹ "didn't go back"). Every page-level ‹
 *  uses it; a step inside a screen (an editor's, Add's) keeps its own. */
export function backOr(up: () => void): () => void {
  return () => {
    if (canGoBackOnSite()) window.history.back()
    else up()
  }
}
