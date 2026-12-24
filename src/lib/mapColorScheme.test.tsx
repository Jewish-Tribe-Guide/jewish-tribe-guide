// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { mapColorScheme, useMapColorScheme } from './mapColorScheme'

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

describe('useMapColorScheme', () => {
  it('changes when the device switches while the page is open', () => {
    document.body.innerHTML = '<div data-public-site></div>'
    let dark = false
    const listeners = new Set<() => void>()
    vi.stubGlobal('matchMedia', () => ({
      get matches() { return dark },
      addEventListener: (_: string, f: () => void) => listeners.add(f),
      removeEventListener: (_: string, f: () => void) => listeners.delete(f),
    }))
    const seen: string[] = []
    function Probe() {
      seen.push(useMapColorScheme())
      return null
    }
    render(<Probe />)
    expect(seen.at(-1)).toBe('LIGHT')
    act(() => {
      dark = true
      listeners.forEach((f) => f())
    })
    expect(seen.at(-1)).toBe('DARK')
  })
})
