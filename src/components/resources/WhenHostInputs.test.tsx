// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

import { HostInput, WhenInput } from './WhenHostInputs'

afterEach(cleanup)

function controlled(Input: typeof HostInput, initial: unknown = null) {
  const changes: unknown[] = []
  function C() {
    const [v, setV] = useState<unknown>(initial)
    return <Input id="f" label="Field" labelClass="" value={v} onChange={(x) => (changes.push(x), setV(x))} />
  }
  renderWithProviders(<C />)
  return changes
}

describe('Hosted by', () => {
  let fetchMock: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ ok: true, resources: [{ id: 'k1', name: 'Kesher Israel', category: 'shuls', address: '2300 Pine St, Philadelphia' }, { id: 'm1', name: 'Mekor Habracha', category: 'shuls' }] }),
    )
  })
  afterEach(() => fetchMock.mockRestore())

  it('finds a place by name, keeps its id and name, and × takes it off', async () => {
    const changes = controlled(HostInput)
    await userEvent.type(screen.getByTestId('host-search'), 'kesh')
    await userEvent.click(await screen.findByRole('button', { name: /Kesher Israel/ }))
    expect(changes.at(-1)).toEqual({ id: 'k1', name: 'Kesher Israel' })
    await userEvent.click(screen.getByTestId('host-chosen'))
    expect(changes.at(-1)).toBeNull()
    expect(screen.getByTestId('host-search')).toBeTruthy()
  })
})

describe('When', () => {
  it('a day and a start, and nothing typed is none', async () => {
    const changes = controlled(WhenInput)
    const day = screen.getByTestId('when-date')
    await userEvent.type(day, '2026-12-09')
    await userEvent.type(screen.getByTestId('when-start'), '19:30')
    expect(changes.at(-1)).toEqual({ date: '2026-12-09', start: '19:30' })
    await userEvent.clear(screen.getByTestId('when-start'))
    await userEvent.clear(day)
    expect(changes.at(-1)).toBeNull()
  })
})
