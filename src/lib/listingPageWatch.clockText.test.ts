import { describe, it, expect } from 'vitest'
import { clockText } from './listingPageWatch'
import { chooseTimes } from './schedulePages'

// One service listed twice, from two pages that write its time two ways
// (the whole-listing test, Dec 23).
describe('a time is written one way', () => {
  it('a calendar’s short forms are the same time', () => {
    for (const t of ['6:00p', '6:00 pm', '6:00 p.m.', '6:00PM', '18:00']) expect(clockText(t), t).toBe('6:00 PM')
    expect(clockText('9:30a')).toBe('9:30 AM')
    expect(clockText('After Mincha')).toBe('After Mincha')
  })

  it('so two pages giving one dated service give it once', () => {
    const line = (t: string) => `Kabbalas Shabbos Fri Dec 25 ${clockText(t)}`
    const got = chooseTimes([{ url: 'https://shul.example/', lines: [line('6:00p')] }, { url: 'https://shul.example/cal', lines: [line('6:00 PM')] }])
    expect(got.lines.map((l) => l.line)).toEqual(['Kabbalas Shabbos Fri Dec 25 6:00 PM'])
  })
})
