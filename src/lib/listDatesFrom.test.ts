import { describe, expect, it } from 'vitest'
import { listDatesFrom } from './useMinyanSchedule'
import type { DateFacts } from './schedules'

// Sixteen dates from Sun Oct 4: Sukkos on the seventh (Oct 10, Shabbos)
// and eighth, Chol HaMoed to Hoshana Rabbah, then Shemini Atzeres and
// Simchas Torah (Oct 17–18).
const day = (i: number, facts: Partial<DateFacts> = {}): DateFacts => {
  const date = new Date(Date.UTC(2026, 9, 4 + i)).toISOString().slice(0, 10)
  return { date, weekday: 'sun', yomTov: false, cholHamoed: false, festival: null, name: null, ...facts }
}
const yt = (name: string) => ({ yomTov: true, festival: 'Sukkos', name })
const chm = (name = 'Chol HaMoed') => ({ cholHamoed: true, festival: 'Sukkos', name })
const sukkos = (from: number) => {
  const run = [yt('Sukkos'), yt('Sukkos'), chm(), chm(), chm(), chm(), chm('Hoshana Rabbah'), yt('Shemini Atzeres'), yt('Simchas Torah')]
  return Array.from({ length: 16 }, (_, i) => day(i, i >= from && i - from < run.length ? run[i - from] : {}))
}

describe('listDatesFrom (Dec 21: one list through the holiday)', () => {
  it('a festival on by the seventh day runs the list to its last day', () => {
    const list = listDatesFrom(sukkos(6))
    expect(list).toHaveLength(15)
    expect(list.at(-1)?.name).toBe('Simchas Torah')
  })

  it('a festival that ends within the seven days, or starts after them, leaves seven', () => {
    expect(listDatesFrom(sukkos(-3))).toHaveLength(7)
    expect(listDatesFrom(sukkos(7))).toHaveLength(7)
    expect(listDatesFrom(Array.from({ length: 16 }, (_, i) => day(i)))).toHaveLength(7)
  })

  it('a day the calendar doesn’t know ends it', () => {
    const dates = sukkos(6).map((d, i) => (i >= 10 ? { ...d, yomTov: null, cholHamoed: null } : d))
    expect(listDatesFrom(dates)).toHaveLength(10)
  })
})
