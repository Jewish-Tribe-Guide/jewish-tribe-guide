import { describe, expect, it } from 'vitest'
import type { Festival } from './festivals'
import { minyanName, TEFILLAH_LABELS, TEFILLAH_ORDER, USUAL_TEFILLOS } from './davening'
import { partOf } from './minyanText'
import { parseAsk } from './ask'
import { TEFILLAH_CHOICES } from './minyanimFilters'
import { asRegularTime, regularMessages, scheduleMessages, tidyScheduleReading } from './scheduleReader'

// The holiday services people look up by name (Dec 21, the user: "Yes,
// add them"): Kol Nidre came through the holiday trial as an unnamed
// "Other 6:45pm", and Yom Tov had no Mussaf of its own.

const yomKippur: Festival = {
  festival: 'Yom Kippur',
  name: 'Yom Kippur 5787',
  from: '2026-09-21',
  to: '2026-09-21',
  days: [{ date: '2026-09-21', yomTov: true, cholHamoed: false, name: 'Yom Kippur', festival: 'Yom Kippur' }],
}
let n = 0
const id = () => `id${++n}`

describe('the holiday services', () => {
  it('each has its own name', () => {
    expect([TEFILLAH_LABELS.mussaf, TEFILLAH_LABELS.selichos, TEFILLAH_LABELS.kol_nidre, TEFILLAH_LABELS.neilah, TEFILLAH_LABELS.shofar, TEFILLAH_LABELS.megillah]).toEqual([
      'Mussaf', 'Selichos', 'Kol Nidre', 'Neilah', 'Shofar', 'Megillah',
    ])
  })

  it('come in the order of the day', () => {
    const at = (t: (typeof TEFILLAH_ORDER)[number]) => TEFILLAH_ORDER.indexOf(t)
    expect(at('selichos')).toBeLessThan(at('shacharis'))
    expect(at('shofar')).toBeLessThan(at('mussaf'))
    expect(at('mincha')).toBeLessThan(at('neilah'))
    expect(at('kol_nidre')).toBeLessThan(at('maariv'))
    expect(at('megillah')).toBeLessThan(at('other'))
  })

  it("aren't offered for a shul's usual week", () => {
    for (const t of ['mussaf', 'selichos', 'kol_nidre', 'neilah', 'shofar', 'megillah', 'shabbos_mussaf'] as const) expect(USUAL_TEFILLOS).not.toContain(t)
    expect(USUAL_TEFILLOS).toContain('mincha_maariv')
  })

  it('Mussaf, Shofar and Selichos are a Shabbos morning', () => {
    for (const tefillah of ['mussaf', 'shofar', 'selichos'] as const) expect(partOf({ id: 'a', tefillah, days: ['sat'], time: '10:00am' }, 'sat')).toBe('morning')
  })

  it('search finds them by name, however spelled', () => {
    expect(parseAsk('kol nidre').minyan?.tefillos).toEqual(['kol_nidre'])
    expect(parseAsk('kol nidrei times').terms).not.toContain('kol')
    expect(parseAsk('selichos').minyan?.tefillos).toEqual(['selichos'])
    expect(parseAsk('slichot').minyan?.tefillos).toEqual(['selichos'])
    expect(parseAsk('neilah').minyan?.tefillos).toEqual(['neilah'])
    expect(parseAsk('shofar').minyan?.tefillos).toEqual(['shofar'])
    expect(parseAsk('megillah reading').minyan?.tefillos).toEqual(['megillah'])
    expect(parseAsk('mussaf').minyan?.tefillos).toEqual(['shabbos_mussaf', 'mussaf'])
  })

  it('the Mussaf chip takes in Yom Tov Mussaf', () => {
    expect(TEFILLAH_CHOICES.find((c) => c.label === 'Mussaf')?.tefillos).toEqual(['shabbos_mussaf', 'mussaf'])
  })
})

describe('the holiday reader names them', () => {
  it('is told which is which', () => {
    const [system] = scheduleMessages({ text: 'x' }, yomKippur, 'BZBI') as { content: string }[]
    expect(system.content).toContain('kol_nidre (Kol Nidre)')
    expect(system.content).toMatch(/Mussaf on Yom Tov[^.]*is mussaf/)
  })

  // Dec 21 rerun: told it could put Yizkor "in notes of the nearest
  // prayer", the reader hid Yizkor and Hakafos under Shacharis and Maariv,
  // and filled notes with classes, Daf Yomi and kiddush lunches.
  it('gives Yizkor and Hakafos their own named time, and leaves programs out', () => {
    const [system] = scheduleMessages({ text: 'x' }, yomKippur, 'BZBI') as { content: string }[]
    expect(system.content).toMatch(/Yizkor, Tashlich and Hakafos with a time of their own are their own entry/)
    expect(system.content).not.toMatch(/notes" of the nearest prayer/)
    expect(system.content).toMatch(/Daf Yomi[^.]*leave it out, and never put it in another time's "notes"/)
  })

  // The same rerun, after that change: BZBI's "8:30 AM Service in Goldberg
  // Sanctuary" came back as an "other" named for it, and "approximately
  // 10:30am" was kept as the time.
  // Dec 21 rerun: Chabad of the Main Line's every time carried "Morning
  // Services" or "Afternoon Services", which tell a visitor nothing.
  it('drops notes that only say it is a service', () => {
    const f = { name: 'Rosh Hashanah', festival: 'Rosh Hashanah', from: '2026-09-12', to: '2026-09-13', days: [{ date: '2026-09-12', yomTov: true }, { date: '2026-09-13', yomTov: true }] } as unknown as Festival
    let i = 0
    const t = (tefillah: string, notes: string) => ({ tefillah, time: '9:00am', quote: '9:00am Services', on: ['2026-09-12'], notes })
    const r = tidyScheduleReading(
      { times: [t('shacharis', 'Morning Services'), t('mincha', 'Afternoon Services'), t('maariv', 'Evening Services'), t('shacharis', 'Shacharis'), t('shacharis', 'Family Service'), t('shacharis', 'Kahaner Auditorium')] },
      f,
      { kind: 'photo' } as never,
      () => String(i++),
    )
    expect(r.times.map((x) => x.notes)).toEqual([undefined, undefined, undefined, undefined, 'Family Service', 'Kahaner Auditorium'])
    const [system] = scheduleMessages({ text: 'x' }, f, 'BZBI') as { content: string }[]
    expect(system.content).toContain('Never a note that only says it\'s a service')
  })

  it('reads a plain "Service" as the prayer of its hour, and a time without "approximately"', () => {
    const [system] = scheduleMessages({ text: 'x' }, yomKippur, 'BZBI') as { content: string }[]
    expect(system.content).toMatch(/A service named for no prayer[^.]*shacharis in the morning/)
    expect(system.content).toContain('"approximately 10:30am" or "~6:50pm" gives "10:30am" or "6:50pm"')
  })

  it("the weekly reader isn't offered them", () => {
    const [system] = regularMessages({ text: 'x' }, { today: '2026-12-20', days: [{ date: '2026-12-20', names: [] }] }, 'BZBI') as { content: string }[]
    expect(system.content).not.toContain('kol_nidre')
    expect(system.content).toContain('mincha_maariv')
  })

  it('Neilah and Kol Nidre at a bare "6:30" are the evening, a Megillah reading could be either', () => {
    expect(asRegularTime('neilah', '6:30').time).toBe('6:30pm')
    expect(asRegularTime('kol_nidre', '6:45').time).toBe('6:45pm')
    expect(asRegularTime('megillah', '7:00').time).toBe('7:00 (am or pm not said)')
    expect(asRegularTime('selichos', '6:15').time).toBe('6:15am')
  })

  it('an "other" time always has a name: from the page when the AI gave none', () => {
    const page = '11:00am Yizkor\n8:15pm: Hakafos\n7:00pm'
    const r = tidyScheduleReading(
      { times: [
        { tefillah: 'other', on: ['2026-09-21'], time: '11:00am', quote: '11:00am Yizkor' },
        { tefillah: 'other', on: ['2026-09-21'], time: '8:15pm', quote: '8:15pm: Hakafos' },
        { tefillah: 'other', on: ['2026-09-21'], time: '7:00pm', quote: '7:00pm' },
      ] },
      yomKippur, { text: page }, id,
    )
    expect(r.times.map((t) => t.notes)).toEqual(['Yizkor', 'Hakafos'])
  })
})

describe('an "other" time shows by its name', () => {
  it('its name, not "Other"', () => {
    expect(minyanName({ tefillah: 'other', notes: 'Yizkor' })).toEqual({ name: 'Yizkor', note: undefined })
    expect(minyanName({ tefillah: 'other' })).toEqual({ name: 'Other', note: undefined })
    expect(minyanName({ tefillah: 'kol_nidre', notes: 'Main sanctuary' })).toEqual({ name: 'Kol Nidre', note: 'Main sanctuary' })
  })
})
