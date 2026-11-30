// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { EruvMapInput } from './EruvMapInput'

// Board G3 (Nov 30): a visitor's Map in Edit listing.

const file = { lines: [{ name: 'Line', points: [[39.95, -75.17] as [number, number]] }] }
vi.mock('@/lib/useEruvStatuses', () => ({
  useEruvStatuses: () => ({ available: true, timezone: 'UTC', candles: null, mapsVersion: 'v1', eruvim: [{ id: 'cc', name: 'Center City Eruv' }] }),
  useEruvMaps: () => new Map([['cc', file]]),
}))
vi.mock('@/lib/communityContext', () => ({ useCommunitySlug: () => 'philly', useCommunityPlace: () => ({ center: { lat: 0, lng: 0 }, region: '' }) }))
// Google's map isn't in jsdom: a stand-in that taps one spot, and says
// which spot it rings.
vi.mock('./EruvMap', () => ({
  default: ({ onPick, picked }: { onPick?: (at: [number, number]) => void; picked?: [number, number] | null }) => (
    <button type="button" data-testid="eruv-map" data-picked={picked ? picked.join(',') : ''} onClick={() => onPick?.([39.9512345678, -75.1712345678])}>
      map
    </button>
  ),
}))

afterEach(cleanup)

const stored = { url: 'https://cc.example/map.kml', leaveOut: ['Old'], notes: [{ at: [1, 2], text: 'Older note', on: '2026-11-01T00:00:00Z' }] }

function setup(value: unknown = stored) {
  const onChange = vi.fn()
  render(<EruvMapInput itemId="cc" name="Center City Eruv" initial={stored} value={value} onChange={onChange} />)
  return onChange
}

describe('a visitor’s Map in Edit listing (board G3)', () => {
  it('a spot tapped and what’s wrong there is a note on the map, with the listing’s own kept', () => {
    const onChange = setup()
    fireEvent.change(screen.getByLabelText('Something wrong on the map?'), { target: { value: 'Wire down at 25th' } })
    expect(screen.getByText('Tap the place on the map.')).toBeTruthy()
    fireEvent.click(screen.getByTestId('eruv-map'))
    expect(screen.getByTestId('eruv-map').dataset.picked).toBe('39.951235,-75.171235')
    const sent = onChange.mock.calls.at(-1)![0]
    expect(sent).toMatchObject({ url: stored.url, leaveOut: ['Old'] })
    expect(sent.notes).toEqual([stored.notes[0], expect.objectContaining({ at: [39.951235, -75.171235], text: 'Wire down at 25th' })])
  })

  it('a spot with nothing said, or words taken back, sends nothing', () => {
    const onChange = setup()
    fireEvent.click(screen.getByTestId('eruv-map'))
    expect(onChange).toHaveBeenLastCalledWith(stored)
    fireEvent.change(screen.getByLabelText('Something wrong on the map?'), { target: { value: 'Gap' } })
    fireEvent.change(screen.getByLabelText('Something wrong on the map?'), { target: { value: ' ' } })
    expect(onChange).toHaveBeenLastCalledWith(stored)
  })

  it('a newer map is its address', () => {
    const onChange = setup()
    fireEvent.change(screen.getByLabelText('Or a newer map'), { target: { value: 'https://www.google.com/maps/d/viewer?mid=new' } })
    expect(onChange.mock.calls.at(-1)![0]).toMatchObject({ url: 'https://www.google.com/maps/d/viewer?mid=new', leaveOut: ['Old'], notes: stored.notes })
  })

  it('reopened, it shows what this edit already says', () => {
    setup({ ...stored, notes: [...stored.notes, { at: [3, 4], text: 'Gap by the bridge', on: '2026-11-30T12:00:00Z' }] })
    expect((screen.getByLabelText('Something wrong on the map?') as HTMLTextAreaElement).value).toBe('Gap by the bridge')
    expect(screen.getByTestId('eruv-map').dataset.picked).toBe('3,4')
  })
})
