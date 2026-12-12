/** Google's own dark map on the public site when the phone or computer is
 *  set to dark (board dark-mode, Dec 12). Read once, when the map is made:
 *  Google takes it only then. The admin's maps stay light, as the admin
 *  does. */
export function mapColorScheme(): 'DARK' | 'LIGHT' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'LIGHT'
  if (!document.querySelector('[data-public-site]')) return 'LIGHT'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'DARK' : 'LIGHT'
}
