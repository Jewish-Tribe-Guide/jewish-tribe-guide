// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { EruvMapAdmin, EruvStatusAdmin } from './EruvFieldInputs'

// Tracker 110 (Nov 30): an eruv's Status and Map rows as an admin opens
// them on Places, the shared place screen.

vi.mock('./EruvMapPreview', () => ({ default: () => <div data-testid="preview" /> }))
afterEach(cleanup)

const eruv = {
  id: 'cc',
  name: 'CC',
  rawLine: { lines: [{ name: 'River', points: [] }, { name: 'Bridge', points: [] }], marks: [{ name: 'Gate', at: [0, 0] }] },
  lineMissing: ['Old part'],
} as never

describe('an eruv’s Map row on Places', () => {
  const note = { at: [1, 2], text: 'Wire down', on: '2026-11-30T12:00:00Z' }
  const value = { url: 'https://cc.example/m.kml', leaveOut: ['Bridge'], notes: [note] }

  it('a part unticked is left out, and markers can be hidden', () => {
    const onChange = vi.fn()
    render(<EruvMapAdmin eruv={eruv} value={value} onChange={onChange} />)
    expect(screen.getByTestId('eruv-line-missing').textContent).toContain('“Old part”')
    expect((screen.getByLabelText('Bridge') as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('River'))
    expect(onChange).toHaveBeenLastCalledWith({ ...value, leaveOut: ['Bridge', 'River'] })
    fireEvent.click(screen.getByLabelText('Its markers'))
    expect(onChange).toHaveBeenLastCalledWith({ ...value, hidePoints: true })
  })

  it('a visitor’s note is cleared here', () => {
    const onChange = vi.fn()
    render(<EruvMapAdmin eruv={eruv} value={value} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear “Wire down”' }))
    expect(onChange).toHaveBeenLastCalledWith({ ...value, notes: [] })
  })
})

describe('an eruv’s Status row on Places', () => {
  // Board H6 (Dec 1): whether a page dates its post is worked out from the
  // post, so there's nothing to tick.
  it('a page has no Dated to tick, and a visitor’s word can be cleared', () => {
    const onChange = vi.fn()
    const value = { page: 'https://cc.example/status', said: { status: 'down', at: '2026-11-27T20:10:00Z' } }
    render(<EruvStatusAdmin eruv={undefined} now={0} timezone="UTC" value={value} onChange={onChange} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByTestId('eruv-status-said').textContent).toContain('Down, from a visitor')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenLastCalledWith({ page: value.page, said: undefined })
  })

  it('an emailed status has no Dated to tick', () => {
    render(<EruvStatusAdmin eruv={undefined} now={0} timezone="UTC" value={{ email: 'e@x.co' }} onChange={vi.fn()} />)
    expect(screen.queryByLabelText('Its page dates each week’s post')).toBeNull()
  })
})
