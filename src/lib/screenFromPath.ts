import type { AppMode } from '@/types'

/** Which screen the URL is on, in the vocabulary MobileTabBar already speaks.
 *  Derived from the path rather than tracked in state — there is exactly one
 *  source of truth for what's on screen now, and it's the URL. Shared by the
 *  phone's tab bar and the computer's side column. */
export function screenFromPath(pathname: string): { mode: AppMode; cardId: string | null } {
  // ['', community, ...rest]
  const rest = pathname.split('/').filter(Boolean).slice(1)
  const first = rest[0]
  if (!first) return { mode: 'home', cardId: null }
  if (first === 'map') return { mode: 'map', cardId: null }
  if (first === 'feedback') return { mode: 'feedback', cardId: null }
  if (first === 'browse') return { mode: 'browse', cardId: null }
  if (first === 'you') return { mode: 'you', cardId: null }
  if (first === 'changes') return { mode: 'changes', cardId: null }
  // Anything else is a category or form slug.
  return { mode: 'find', cardId: first }
}
