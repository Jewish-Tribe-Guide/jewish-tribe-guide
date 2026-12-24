// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FindResourcesConnected from './FindResourcesConnected'

// A page that has been left writes nothing to the address bar. Next keeps
// the page behind alive for a moment, and its own upkeep of the address
// (the list's filters, the Minyanim view) then ran after the visitor had
// moved on: built from its own path, it put its address over the next
// page's. Leaving the minyan board by a shul's name, the shul's page sat
// under "/philly/synagogue" (CI, Dec 24).

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/philly/synagogue',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('./FindResources', () => ({
  default: ({ onParamsChange }: { onParamsChange: (c: Record<string, string | null>, o?: { replace?: boolean }) => void }) => (
    <button onClick={() => onParamsChange({ davening: null, q: 'kept' }, { replace: true })}>its own upkeep</button>
  ),
}))

const show = () => render(<FindResourcesConnected {...({} as React.ComponentProps<typeof FindResourcesConnected>)} />)
const upkeep = () => userEvent.click(screen.getByRole('button', { name: 'its own upkeep' }))

beforeEach(() => window.history.replaceState(null, '', '/philly/synagogue?davening=1'))
afterEach(cleanup)

describe('a category page’s writes to the address', () => {
  it('on its own address: written', async () => {
    show()
    await upkeep()
    expect(window.location.pathname + window.location.search).toBe('/philly/synagogue?q=kept')
  })

  it('once the visitor has moved to another page: nothing is written over that page’s address', async () => {
    show()
    await upkeep()
    // Next pushes the shul's own address; this page is still alive behind it.
    window.history.pushState(null, '', '/philly/synagogue/made-up-shul-1')
    await upkeep()
    expect(window.location.pathname + window.location.search).toBe('/philly/synagogue/made-up-shul-1')
  })

  it('before the address bar has shown this page at all, it is still arriving, and writes', async () => {
    window.history.replaceState(null, '', '/philly')
    show()
    await upkeep()
    expect(window.location.pathname + window.location.search).toBe('/philly/synagogue?q=kept')
  })
})
