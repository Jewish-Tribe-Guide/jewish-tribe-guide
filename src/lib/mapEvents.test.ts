import { describe, expect, it } from 'vitest'
import { nextEvent, nextEventNote } from './mapEvents'

describe('nextEvent', () => {
  it('is the soonest from today on, or null', () => {
    const list = [
      { name: 'Gone', date: '2026-12-04' },
      { name: 'Later', date: '2026-12-20' },
      { name: 'Soon', date: '2026-12-09' },
    ]
    expect(nextEvent(list, '2026-12-05')?.name).toBe('Soon')
    expect(nextEvent(list, '2026-12-21')).toBeNull()
    expect(nextEvent(undefined, '2026-12-05')).toBeNull()
  })
})

describe('nextEventNote', () => {
  it('says the event, its day and its time', () => {
    expect(nextEventNote({ id: 'a', name: 'Chanukah party', date: '2026-12-09', start: '19:30' }, '2026-12-05')).toBe('Chanukah party · Wed, Dec 9 · 7:30 PM')
  })
  it('says today and tomorrow as words, and leaves out a time it has not got', () => {
    expect(nextEventNote({ id: 'a', name: 'Kiddush', date: '2026-12-05' }, '2026-12-05')).toBe('Kiddush · Today')
    expect(nextEventNote({ id: 'a', name: 'Shiur', date: '2026-12-06', start: '20:00' }, '2026-12-05')).toBe('Shiur · Tomorrow · 8 PM')
  })
})
