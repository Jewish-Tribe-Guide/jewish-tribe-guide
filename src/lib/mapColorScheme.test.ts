// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mapColorScheme } from './mapColorScheme'

const prefer = (dark: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q === '(prefers-color-scheme: dark)' }))

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('mapColorScheme', () => {
  it('is dark on the public site when the device is set to dark', () => {
    document.body.innerHTML = '<div data-public-site></div>'
    prefer(true)
    expect(mapColorScheme()).toBe('DARK')
  })
  it('is light on the public site when the device is light', () => {
    document.body.innerHTML = '<div data-public-site></div>'
    prefer(false)
    expect(mapColorScheme()).toBe('LIGHT')
  })
  it('stays light on the admin, whatever the device', () => {
    document.body.innerHTML = '<div data-admin-site></div>'
    prefer(true)
    expect(mapColorScheme()).toBe('LIGHT')
  })
})
