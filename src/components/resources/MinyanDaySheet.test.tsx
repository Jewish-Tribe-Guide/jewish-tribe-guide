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

// Dec 24 (the user, on two "Say you're coming" stacked at the foot of a
// day with two sign-up minyanim): "should we do say you're coming under the
// minyan it belongs to?"
describe('a day with two minyanim to sign up for', () => {
  const two = (first: string, second: string): DaySheetDay => ({
    date: '2026-12-24',
    rows: [
      { minyan: { id: 'a', tefillah: 'shacharis', days: ['thu'], time: '7:15am', signUp: { link: first } }, time: '7:15 AM', source: 'usual' },
      { minyan: { id: 'b', tefillah: 'mincha', days: ['thu'], time: '2:00pm', signUp: { link: second } }, time: '2:00 PM', source: 'usual' },
    ],
  })

  it('each sign-up is under its own minyan, and none is left at the foot', () => {
    render(<DaySheetBody day={two('https://chat.whatsapp.com/Shach', 'https://chat.whatsapp.com/Minch')} resourceId="mekor" shul={shul} />)
    const rows = screen.getAllByTestId('day-sheet-row')
    expect(rows.map((r) => r.querySelector('a[href^="https://chat.whatsapp.com/"]')?.getAttribute('href'))).toEqual(['https://chat.whatsapp.com/Shach', 'https://chat.whatsapp.com/Minch'])
    expect(screen.getAllByText(/Say you.re coming/)).toHaveLength(2)
    expect(screen.getAllByTestId('day-sheet-row-sign-up')).toHaveLength(2)
  })

  it('one sign-up for both is one button at the foot, as before', () => {
    render(<DaySheetBody day={two('https://chat.whatsapp.com/Both', 'https://chat.whatsapp.com/Both')} resourceId="mekor" shul={shul} />)
    expect(screen.getAllByText(/Say you.re coming/)).toHaveLength(1)
    expect(screen.queryByTestId('day-sheet-row-sign-up')).toBeNull()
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
