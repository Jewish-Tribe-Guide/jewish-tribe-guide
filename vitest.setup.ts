// Adds jest-dom's matchers (toBeInTheDocument, toHaveTextContent, ...) to
// Vitest's `expect` — imported once here rather than per component test file.
// A no-op for the plain-function tests that don't render anything.
import '@testing-library/jest-dom/vitest'
import { installMockGeolocation } from './src/test/geolocationMock'
import { installMockIntersectionObserver } from './src/test/intersectionObserverMock'
import { afterEach, beforeAll, vi } from 'vitest'
import { forgetConfirmed } from './src/lib/confirmedHere'
import { dropPendingMoves } from './src/components/admin/moveQueue'
import { configure } from '@testing-library/dom'
import { installTestClock } from './src/test/testClock'

// Every test file starts at the same moment, whatever the day is
// (testClock.ts): a test that reads the clock can't go stale by date.
installTestClock()

// findBy*/waitFor wait 1s by default. CI runs the suite under coverage, where
// a heavy component can take longer than that to open, and main's run failed
// on exactly that (Nov 20: ModerationQueue's "1 of 2", 43 tests, 8.4s for
// the file, green 5/5 locally). A wait shorter than the machine needs is a
// budget, not a bug in the code under test (AGENTS.md). 5s, as Playwright's
// expect: a real regression still fails, a few seconds later.
configure({ asyncUtilTimeout: 5_000 })

// next/dynamic loads a piece's code on first render, so a test would find it
// missing for a moment. Here it loads with the file instead; see eagerDynamic.
vi.mock('next/dynamic', () => import('./src/test/eagerDynamic'))

// The admin reads every watch job in one request; a component test answers
// each job's own route instead (fetchJobsByRoute). useWatchJobs.test.tsx
// unmocks it to test the one request itself.
vi.mock('@/components/admin/fetchJobs', () => import('./src/test/fetchJobsByRoute'))

// A page with no map draws the home's rail beside it on a computer
// (CategoryBandFrame). In a page's own test, only its menu (menuOnlyRail).
vi.mock('@/components/home/PageRail', () => import('./src/test/menuOnlyRail'))
beforeAll(async () => {
  const { dynamicLoaded } = await import('./src/test/eagerDynamic')
  await dynamicLoaded()
  // The same for pieces loaded ahead on purpose (preloadable.tsx).
  const { preloadEverything } = await import('./src/lib/preloadable')
  await preloadEverything()
})

// What this tab confirmed (confirmedHere) is kept for the life of the page,
// which in a test file is every test in it: one test's Yes would show the
// next one's listing as confirmed.
afterEach(() => forgetConfirmed())

// The same for history moves still queued: a test's router never lands
// one, so it waits out its limit and lands in the next test (moveQueue.ts).
afterEach(() => dropPendingMoves())

// jsdom 30's own window.localStorage isn't reliably wired up through
// vitest's jsdom environment on this toolchain (Node 26 also defines its own
// experimental, unconfigured `localStorage` global, which the two seem to
// conflict over) — `window.localStorage` comes back `undefined` rather than
// jsdom's real Storage implementation. A minimal in-memory stand-in sidesteps
// that entirely rather than depending on a specific jsdom/Node combination.
// A no-op in the default `node` environment (no `window`).
if (typeof window !== 'undefined') {
  function memoryStorage(): Storage {
    const store = new Map<string, string>()
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, String(value)),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() { return store.size },
    }
  }
  for (const target of [globalThis, window]) {
    Object.defineProperty(target, 'localStorage', {
      value: memoryStorage(),
      configurable: true,
      writable: true,
    })
    Object.defineProperty(target, 'sessionStorage', {
      value: memoryStorage(),
      configurable: true,
      writable: true,
    })
  }

  // jsdom doesn't implement window.matchMedia at all (not a stub gap, just
  // absent) — anything using useIsMobile() (SiteHeader, CommunitySwitcher,
  // ...) throws without this. Always reports `matches: false` (desktop),
  // matching useIsMobile's own SSR-safe default; a test that specifically
  // needs the mobile branch should override window.matchMedia itself.
  if (!window.matchMedia) {
    window.matchMedia = (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })
  }

  // jsdom has no navigator.geolocation at all — see geolocationMock.ts for
  // the full rationale and how to drive a specific success/error path.
  installMockGeolocation()

  // jsdom has no IntersectionObserver either — see intersectionObserverMock.ts
  // for the full rationale and how to drive a specific "now it's visible" path.
  installMockIntersectionObserver()

  // jsdom has no setPointerCapture/releasePointerCapture/hasPointerCapture at
  // all (not a stub gap, just absent — same as matchMedia above) — anything
  // driving a custom drag gesture via Pointer Events (MobileNearbySheet's
  // bottom sheet) throws without this the moment a test fires a real
  // pointerdown on the draggable element. No-ops are enough: nothing here
  // asserts on capture state itself, only on the drag logic that runs
  // alongside the call.
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {}
    Element.prototype.releasePointerCapture = () => {}
    Element.prototype.hasPointerCapture = () => false
  }

  // jsdom has no ResizeObserver either — a no-op stand-in (never fires a
  // callback) is enough for components that only use it to measure an
  // element after mount (ResourceMapView's map-box/overlay height tracking);
  // nothing here depends on a real resize actually being observed.
  if (!window.ResizeObserver) {
    class NoopResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver = NoopResizeObserver as unknown as typeof ResizeObserver
  }
}
