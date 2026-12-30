// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useNavTransitionProps } from './navTransitions'

// From Sep 10 to Dec 29 an iPhone was given neither `enter` nor `exit`
// (facebook/react#35336, since fixed). Every device gets the same now.
function setUserAgent(ua: string, platform = '', maxTouchPoints = 0) {
  vi.stubGlobal('navigator', { userAgent: ua, platform, maxTouchPoints })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const MAP = { 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'none' }

describe('useNavTransitionProps', () => {
  it.each([
    ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', '', 0],
    ['an iPhone in Chrome', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/128.0.0.0 Mobile/15E148 Safari/604.1', '', 0],
    ['an iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'MacIntel', 5],
    ['an Android phone', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36', '', 5],
  ])('names the slide both ways on %s', (_what, ua, platform, touch) => {
    setUserAgent(ua, platform, touch)
    const { result } = renderHook(() => useNavTransitionProps())
    expect(result.current).toEqual({ enter: MAP, exit: MAP, default: 'none' })
  })
})
