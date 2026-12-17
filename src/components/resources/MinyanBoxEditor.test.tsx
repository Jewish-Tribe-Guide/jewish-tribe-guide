// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { Minyan } from '@/lib/davening'
import { minyanWriting } from '@/lib/minyanText'
import MinyanBoxEditor from './MinyanBoxEditor'

afterEach(cleanup)

// South Philadelphia Shtiebel's week, read again Nov 11: every minyan came
// back under a new id, two with a note reworded. The user: "is there any
// visual way to indicate that this isn't a completely new row?"
describe('MinyanBoxEditor: a week read again', () => {
  const site: Minyan[] = [
    { id: 'a', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '5:00 PM', notes: 'until 6:00 PM' },
    { id: 'b', tefillah: 'mincha', days: ['sat'], time: '4:15 PM', notes: 'until 5:28 PM; seudah shlishit' },
  ]
  const read: Minyan[] = [
    { id: 'x', tefillah: 'kabbalas_shabbos', days: ['fri'], time: '5:00 PM', notes: 'until 6:00 PM' },
    { id: 'y', tefillah: 'mincha', days: ['sat'], time: '4:15 PM', notes: 'until 5:28 PM; and seudah shlishit' },
  ]

  it('marks only the minyan whose note changed, as Changed with its old note crossed out', () => {
    render(
      <MinyanBoxEditor
        original={site}
        initial={read}
        box="shabbos"
        boxTitle="This week’s schedule"
        place="South Philadelphia Shtiebel"
        writing={minyanWriting}
        onChange={vi.fn()}
        onStep={vi.fn()}
        send={(n) => <span data-testid="send">{n}</span>}
      />,
    )
    const rows = screen.getAllByRole('button').filter((b) => /PM/.test(b.textContent ?? ''))
    const ks = rows.find((r) => /Kabbalas Shabbos/.test(r.textContent ?? ''))!
    const mincha = rows.find((r) => /Mincha/.test(r.textContent ?? ''))!
    expect(ks).not.toHaveTextContent(/New|Changed/)
    expect(mincha).toHaveTextContent('Changed')
    expect(mincha).not.toHaveTextContent('New')
    expect(within(mincha).getByText(/seudah shlishit$/, { selector: 'del' })).toHaveTextContent(/^Until 5:28 PM; seudah shlishit$/i)
    expect(screen.getByTestId('send')).toHaveTextContent('1')
  })
})

// Board T3c (Dec 4): Chabad's Mincha/Maariv "Call to Confirm" was taken off
// and the card said nothing; changed days showed no old days. A taken-off
// minyan stays, crossed out and red; a changed one crosses out what it was,
// yellow; a new one is green.
describe('MinyanBoxEditor: what a change takes off, changes and adds', () => {
  const box = (original: Minyan[], initial: Minyan[]) =>
    render(
      <MinyanBoxEditor
        original={original}
        initial={initial}
        box="weekday"
        boxTitle="Usual weekday times"
        place="B’nai Abraham Chabad"
        writing={minyanWriting}
        onChange={vi.fn()}
        onStep={vi.fn()}
        send={(n) => <span data-testid="send">{n}</span>}
      />,
    )
  const shach: Minyan = { id: 's', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:15 AM' }
  const mm: Minyan = { id: 'm', tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'Call to Confirm' }
  const tag = (row: HTMLElement) => row.querySelector('[data-mark-tag]')?.getAttribute('data-mark-tag') ?? null

  it('a minyan taken off stays, crossed out, red and Taken off, and opens nothing', () => {
    box([shach, mm], [shach])
    const gone = document.querySelector('[data-taken-off]') as HTMLElement
    expect(gone).toHaveTextContent(/Call to confirm/i)
    expect(tag(gone)).toBe('Taken off')
    expect(gone.querySelector('.line-through')).not.toBeNull()
    expect(gone.querySelector('.bg-red-50')).not.toBeNull()
    expect(within(gone).queryByRole('button')).toBeNull()
    expect(screen.getByTestId('send')).toHaveTextContent('1')
  })

  it('changed days: the old days crossed out before the new, yellow and Changed', () => {
    box([mm], [{ ...mm, days: ['mon', 'tue', 'wed', 'thu'] }])
    const row = screen.getByRole('button', { name: /Call to confirm/i })
    expect(within(row).getByText('Sun–Thu', { selector: 'del' })).toBeInTheDocument()
    expect(row).toHaveTextContent('Mon–Thu')
    expect(row).not.toHaveTextContent(/was /i)
    expect(tag(row)).toBe('Changed')
    expect(row).toHaveClass('bg-yellow-50')
  })

  it('a changed time: the old time crossed out before the new', () => {
    box([shach], [{ ...shach, time: '7:05 AM' }])
    const row = screen.getByRole('button', { name: /7:05 AM/ })
    expect(within(row).getByText('7:15 AM', { selector: 'del' })).toBeInTheDocument()
    expect(row).not.toHaveTextContent(/was /i)
  })

  it('a new minyan is green and New', () => {
    box([shach], [shach, { id: 'n', tefillah: 'shacharis', days: ['sun'], time: '9:05 AM' }])
    const row = screen.getByRole('button', { name: /9:05 AM/ })
    expect(tag(row)).toBe('New')
    expect(row).toHaveClass('bg-green-50')
  })
})


// Dec 17: Read now on Add a place filled in Sons of Israel's times while
// "Usual weekday times" was open, and the box still said "No times listed
// yet" until it was closed and opened again.
describe('MinyanBoxEditor: times filled in while it is open', () => {
  it('shows the list the host gives it now, not the one it opened with', () => {
    const props = {
      original: [] as Minyan[],
      box: 'weekday' as const,
      boxTitle: 'Usual weekday times',
      place: 'Sons of Israel',
      writing: minyanWriting,
      onChange: vi.fn(),
      onStep: vi.fn(),
      send: () => null,
    }
    const { rerender } = render(<MinyanBoxEditor {...props} initial={[]} />)
    expect(screen.getByText(/No times listed yet/)).toBeInTheDocument()
    rerender(<MinyanBoxEditor {...props} initial={[{ id: 'r', tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45am' }]} />)
    expect(screen.queryByText(/No times listed yet/)).not.toBeInTheDocument()
    expect(document.body).toHaveTextContent(/Shacharis.*6:45/i)
  })
})
