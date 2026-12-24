import { useSyncExternalStore } from 'react'

/** Google's own dark map on the public site when the phone or computer is
 *  set to dark (board dark-mode, Dec 12). Read once, when the map is made:
 *  Google takes it only then. The admin's maps stay light, as the admin
 *  does. */
export function mapColorScheme(): 'DARK' | 'LIGHT' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'LIGHT'
  if (!document.querySelector('[data-public-site]')) return 'LIGHT'
  return window.matchMedia(DARK_QUERY).matches ? 'DARK' : 'LIGHT'
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function subscribe(onChange: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener?.('change', onChange)
  return () => query.removeEventListener?.('change', onChange)
}

/** The scheme a map should be made in, and a new one when the device
 *  switches (by hand, or at sunset) while the page is open. Google reads
 *  the scheme only when a map is made, so a map keys itself on this and is
 *  made again: one more map load, only when the mode changes (Dec 12). */
export function useMapColorScheme(): 'DARK' | 'LIGHT' {
  return useSyncExternalStore(subscribe, mapColorScheme, () => 'LIGHT')
}
