// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DaySheetBody, type DaySheetDay } from './MinyanDaySheet'

const shul = { name: 'Mekor', href: '/philly/synagogue/mekor', where: '0.2 mi', directions: 'https://maps.example/dir' }
const day = (signUp?: { link: string }): DaySheetDay => ({
  date: '2026-12-17',
  rows: [{ minyan: { id: 'a', tefillah: 'shacharis', days: ['thu'], time: '6:45am', signUp }, time: '6:45 AM', source: 'usual' }],
})

// Board "Tapping a minyan on the board": a minyan with nothing to sign
// up for has Directions as its one button, in blue; beside "Say you're
// coming" it is the second, outlined.
afterEach(cleanup)

describe('the board sheet\'s Directions', () => {
  it('is the blue button when it is the only one', () => {
    render(<DaySheetBody day={day()} resourceId="mekor" shul={shul} />)
    expect(screen.getByTestId('day-sheet-directions')).toHaveAttribute('data-primary')
  })

  it('is outlined under Say you\'re coming', () => {
    render(<DaySheetBody day={day({ link: 'https://chat.whatsapp.com/Mkt' })} resourceId="mekor" shul={shul} />)
    expect(screen.getByText(/Say you.re coming/)).toBeInTheDocument()
    expect(screen.getByTestId('day-sheet-directions')).not.toHaveAttribute('data-primary')
  })
})

// Dec 21: an "Other" time is called by its name, once ("Yizkor 11:00 AM"),
// never "Other" with the name under it.
describe('an Other time', () => {
  it('shows by its name, not twice', () => {
    const other: DaySheetDay = {
      date: '2026-09-21',
      rows: [{ minyan: { id: 'y', tefillah: 'other', days: ['mon'], time: '11:00am', notes: 'Yizkor' }, time: '11:00 AM', source: 'usual' }],
    }
    render(<DaySheetBody day={other} resourceId="mekor" shul={shul} />)
    const row = screen.getByTestId('day-sheet-row')
    expect(row).toHaveTextContent(/^Yizkor 11:00 AM$/)
  })
})
