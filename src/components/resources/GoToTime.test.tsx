// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { mockRouter } from '@/test/nextNavigationMock'
import GoToTime from './GoToTime'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/synagogue',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => false }))

afterEach(cleanup)

async function open(from: number) {
  render(<GoToTime from={from} nowMinutes={600} sunsetMinutes={null} onGo={() => {}} />)
  await act(async () => {
    fireEvent.click(screen.getByTestId('minyanim-from'))
  })
  return { hour: screen.getByRole('spinbutton', { name: 'Hour' }), minute: screen.getByRole('spinbutton', { name: 'Minute' }), ampm: screen.getByRole('spinbutton', { name: 'am or pm' }) }
}

// Board F12: the hour wheel under 12 shows 1 and 2, as an iPhone's does.
describe('Go to’s wheel', () => {
  it('hours and minutes go round: a row on each side of every value', async () => {
    const { hour, minute, ampm } = await open(12 * 60)
    expect(hour.children).toHaveLength(36)
    expect(minute.children).toHaveLength(36)
    expect(ampm.children).toHaveLength(2)
  })

  it('the arrow keys turn past the end to the start', async () => {
    const { hour, minute } = await open(12 * 60 + 55)
    expect(hour).toHaveAttribute('aria-valuetext', '12')
    fireEvent.keyDown(hour, { key: 'ArrowDown' })
    expect(hour).toHaveAttribute('aria-valuetext', '1')
    fireEvent.keyDown(hour, { key: 'ArrowUp' })
    expect(hour).toHaveAttribute('aria-valuetext', '12')
    fireEvent.keyDown(minute, { key: 'ArrowDown' })
    expect(minute).toHaveAttribute('aria-valuetext', '00')
  })
})
