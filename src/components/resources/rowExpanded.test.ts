// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rowExpanded } from './rowExpanded'
import type { DirectoryResource } from '@/types'

// A listing reached by a link inside the site (a shul's name in the minyan
// board's box) opens when its route renders, while the address bar may
// still be the page before's: Next writes the address once the navigation
// lands. Going by the bar alone, the listing was taken for one opened from
// the list, and "?item=" was written onto its own address (CI, Dec 24:
// /philly/synagogue/<shul>?item=<id>).

const item = { id: 'shul-1', category: 'synagogue', name: 'Made-up Shul', anchorId: 'all', distance: 0, address: '1 Elm St' } as DirectoryResource
const call = (over: { arriving?: boolean; linkedItemId?: string | null } = {}) => {
  const onParamsChange = vi.fn()
  rowExpanded(item, true, {
    openCardIdsRef: { current: new Set<string>() },
    isMobile: false,
    linkedItemId: 'shul-1',
    activeCommunity: { slug: 'philly' },
    category: { id: 'synagogue' },
    onParamsChange,
    hostedId: null,
    pagedItemId: null,
    reopenItemId: null,
    revealedId: null,
    setRevealedId: vi.fn(),
    setClosedMatchFor: vi.fn(),
    reopenKey: null,
    setReopenClosedId: vi.fn(),
    setOpenDialogItemId: vi.fn(),
    ...over,
  })
  return onParamsChange
}

describe('a listing opened: what goes in the address', () => {
  beforeEach(() => window.history.replaceState(null, '', '/philly/synagogue'))

  it('arriving at its own address, with the bar still the list’s: nothing is written', () => {
    expect(call({ arriving: true })).not.toHaveBeenCalled()
  })

  it('the linked listing closed and opened again from the list: its id goes in the address', () => {
    expect(call({ arriving: false })).toHaveBeenCalledWith({ item: 'shul-1' }, expect.anything())
  })

  it('at its own address already: nothing is written, arriving or not', () => {
    window.history.replaceState(null, '', '/philly/synagogue/made-up-shul-1')
    expect(call({ arriving: false })).not.toHaveBeenCalled()
  })

  it('a listing the route doesn’t name is one opened from the list', () => {
    expect(call({ arriving: true, linkedItemId: 'another' })).toHaveBeenCalledWith({ item: 'shul-1' }, { step: expect.any(String) })
  })
})
