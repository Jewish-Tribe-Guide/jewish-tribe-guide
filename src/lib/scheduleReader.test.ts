import { aiReadsDuring, aiReadsFor, type AiRead } from './aiReadLog'
import { describe, expect, it, vi } from 'vitest'
import type { Festival } from './festivals'
import { formatAnchorRule } from './davening'
import { readingMemo } from './readingMemo'
import { clockMinutes } from './clockMinutes'
import { agreedReading, asRegularTime, bareClock, clipNote, datesWritten, withoutPagePointers, namedByLine, quotedIn, READER_TIMEOUT_MS, readingOfMost, readingSignature, readRegular, readSchedule, readSunsetTime, readZmanTime, regularMessages, scheduleMessages, tidyRegularReading, tidyScheduleReading } from './scheduleReader'

const sukkos: Festival = {
  festival: 'Sukkos',
  name: 'Sukkos 5787',
  from: '2026-09-26',
  to: '2026-10-04',
  days: [
    { date: '2026-09-26', yomTov: true, cholHamoed: false, name: 'Sukkos', festival: 'Sukkos' },
    { date: '2026-09-27', yomTov: true, cholHamoed: false, name: 'Sukkos', festival: 'Sukkos' },
    { date: '2026-09-28', yomTov: false, cholHamoed: true, name: 'Chol HaMoed', festival: 'Sukkos' },
    { date: '2026-10-02', yomTov: false, cholHamoed: true, name: 'Hoshana Rabbah', festival: 'Sukkos' },
    { date: '2026-10-04', yomTov: true, cholHamoed: false, name: 'Simchas Torah', festival: 'Sukkos' },
  ],
}
const text = 'Yom Tov (Sat 9/26, Sun 9/27): Shacharis 9:00, Mincha 6:35\nChol HaMoed: Mincha/Maariv 6:30\nSimchas Torah: Hakafos after Maariv 7:30'
let n = 0
const id = () => `id${++n}`

describe('what the AI read, kept to what holds up', () => {
  it('keeps a time with its words from the message, on the festival’s days, named and dated as the festival is', () => {
    const r = tidyScheduleReading(
      {
        times: [
          { tefillah: 'shacharis', on: ['2026-09-26', '2026-09-27'], time: '9:00am', quote: 'Shacharis 9:00' },
          { tefillah: 'mincha_maariv', on: ['chol_hamoed'], time: '6:30pm', quote: 'Mincha/Maariv 6:30' },
          { tefillah: 'other', on: ['2026-10-04'], time: '7:30pm', notes: 'Hakafos', quote: 'Hakafos after Maariv 7:30', unsure: 'Is 7:30 Maariv or Hakafos?' },
        ],
        missing: 'No Mincha on Simchas Torah.',
      },
      sukkos,
      { text },
      id,
    )
    expect(r.schedule).toMatchObject({ name: 'Sukkos 5787', from: '2026-09-26', to: '2026-10-04', mode: 'replace' })
    expect(r.schedule.minyanim.map((m) => [m.tefillah, m.on, m.time])).toEqual([
      ['shacharis', ['2026-09-26', '2026-09-27'], '9:00am'],
      ['mincha_maariv', ['chol_hamoed'], '6:30pm'],
      ['other', ['2026-10-04'], '7:30pm'],
    ])
    expect(r.times[2]).toMatchObject({ quote: 'Hakafos after Maariv 7:30', checked: true, unsure: 'Is 7:30 Maariv or Hakafos?' })
    // What goes on the listing carries no reading bookkeeping.
    expect(Object.keys(r.schedule.minyanim[2]).sort()).toEqual(['id', 'notes', 'on', 'tefillah', 'time'])
    expect(r.missing).toBe('No Mincha on Simchas Torah.')
  })

  it('a pasted message’s bare times go by the same rule', () => {
    const said = 'Mincha 4:15\nMegillah 4:15'
    const r = tidyScheduleReading({ times: [{ tefillah: 'mincha', on: ['yom_tov'], time: '4:15', quote: 'Mincha 4:15' }, { tefillah: 'megillah', on: ['yom_tov'], time: '4:15', quote: 'Megillah 4:15' }] }, sukkos, { text: said }, id)
    expect(r.times.map((x) => x.time)).toEqual(['4:15pm', '4:15 (am or pm not said)'])
  })

  it('drops a time whose words aren’t in the message: the message doesn’t say it', () => {
    const r = tidyScheduleReading({ times: [{ tefillah: 'maariv', on: ['yom_tov'], time: '7:40pm', quote: 'Maariv 7:40' }] }, sukkos, { text }, id)
    expect(r.times).toEqual([])
  })

  it('drops days that aren’t the festival’s, and a time with none left; and an unknown tefillah', () => {
    const r = tidyScheduleReading(
      {
        times: [
          { tefillah: 'shacharis', on: ['2026-12-25'], time: '9:00am', quote: 'Shacharis 9:00' },
          { tefillah: 'shacharis', on: ['2026-09-26', 'someday'], time: '9:00am', quote: 'Shacharis 9:00' },
          { tefillah: 'hallel', on: ['2026-09-26'], time: '10:30am', quote: 'Shacharis 9:00' },
        ],
      },
      sukkos,
      { text },
      id,
    )
    expect(r.times.map((t) => t.on)).toEqual([['2026-09-26']])
  })

  it('a time from sunset becomes one the guide works out each day; anything else is kept as written', () => {
    // Before, "10 min before sunset" went in as words: never a time, so the
    // row never showed, and nothing said so.
    const msg = 'Mincha 10 min before sunset\nMaariv at shkia\nKabbalas Shabbos at candle lighting\nShacharis sunset'
    const r = tidyScheduleReading(
      {
        times: [
          { tefillah: 'mincha', on: ['chol_hamoed'], time: '10 min before sunset', quote: 'Mincha 10 min before sunset' },
          { tefillah: 'maariv', on: ['chol_hamoed'], time: 'at shkia', quote: 'Maariv at shkia' },
          { tefillah: 'kabbalas_shabbos', on: ['2026-10-02'], time: 'at candle lighting', quote: 'Kabbalas Shabbos at candle lighting' },
          { tefillah: 'shacharis', on: ['2026-09-26'], time: 'sunset', quote: 'Shacharis sunset' },
        ],
      },
      sukkos,
      { text: msg },
      id,
    )
    expect(r.schedule.minyanim.map((m) => [m.tefillah, m.time, m.anchor, m.offsetMinutes])).toEqual([
      ['mincha', '10 min before Sunset', 'sunset', -10],
      ['maariv', 'At Sunset', 'sunset', 0],
      ['kabbalas_shabbos', 'at candle lighting', undefined, undefined],
      ['shacharis', 'sunset', undefined, undefined],
    ])
    // The editor says the last two can't be shown (SchedulesInput's test).
  })

  it('reads minutes from sunset however they’re written', () => {
    expect(readSunsetTime('15 minutes after Sunset')).toBe(15)
    expect(readSunsetTime('20 min. prior to shkiah')).toBe(-20)
    expect(readSunsetTime("5 min before sh'kia")).toBe(-5)
    expect(readSunsetTime('Sundown')).toBe(0)
    expect(readSunsetTime('6:30pm')).toBeNull()
    expect(readSunsetTime('after sunset')).toBeNull()
    // A hedge in front is the rule all the same (Mekor Habracha's page).
    expect(readSunsetTime('around 15 minutes before sunset')).toBe(-15)
    expect(readSunsetTime('~20 min before sundown')).toBe(-20)
    expect(readSunsetTime('approx. 10 minutes after shkiah')).toBe(10)
  })

  it('from a photo, nothing to check the words against: kept, and marked so', () => {
    const r = tidyScheduleReading({ times: [{ tefillah: 'shacharis', on: ['2026-09-26'], time: '9:00am', quote: 'Shacharis 9' }] }, sukkos, { image: 'x', mime: 'image/png' }, id)
    expect(r.times[0].checked).toBe(false)
  })

  it('tells the AI the festival’s real days, and sends a photo as a photo', () => {
    const [system] = scheduleMessages({ text }, sukkos, 'Kesher Israel') as { content: string }[]
    expect(system.content).toContain('2026-10-02 (Fri Oct 2): Hoshana Rabbah, Chol HaMoed')
    // The night a day begins is the calendar date before it (seen on dev:
    // "Shemini Atzeres (Fri night Oct 2): Mincha" read onto Sat Oct 3).
    expect(system.content).toMatch(/calendar days, midnight to midnight/)
    const [, user] = scheduleMessages({ image: 'AAAA', mime: 'image/jpeg' }, sukkos, 'Kesher Israel') as { content: { type: string }[] }[]
    expect(user.content.map((c) => c.type)).toEqual(['text', 'image_url'])
  })

  it('sends a calendar posted as pictures as every one of them (Mikveh Israel’s month)', () => {
    const images = [{ mime: 'image/png', b64: 'OCT' }, { mime: 'image/png', b64: 'NOV' }]
    const [, user] = regularMessages({ images }, DAYS, 'Mikveh Israel') as { content: { type: string; image_url?: { url: string } }[] }[]
    expect(user.content.map((c) => c.image_url?.url ?? c.type)).toEqual(['text', 'data:image/png;base64,OCT', 'data:image/png;base64,NOV'])
  })

  // Nov 29: a nightly run keeps what each read used (aiReadLog.ts), with
  // the page the watch being read is on; a failed call is kept too.
  it('notes the tokens each call used, with the watch’s page', async () => {
    const usage = { prompt_tokens: 6100, completion_tokens: 900 }
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"times":[]}' } }], usage })))
    const bad = vi.fn().mockImplementation(async () => new Response('{}', { status: 500 }))
    const save = vi.fn(async (_reads: AiRead[]) => {})
    await aiReadsDuring(() => aiReadsFor('https://shul.example/times', async () => {
      await readSchedule({ text }, sukkos, 'K', { apiKey: 'k', model: 'm', fetchImpl: ok, newId: id })
      await readSchedule({ text }, sukkos, 'K', { apiKey: 'k', model: 'm', fetchImpl: bad, newId: id }).catch(() => null)
    }), save)
    expect(save.mock.calls[0][0]).toEqual([
      expect.objectContaining({ reader: 'schedule', url: 'https://shul.example/times', ok: true, usage }),
      // A 500 is asked once more (Dec 22), and each call is noted.
      expect.objectContaining({ reader: 'schedule', url: 'https://shul.example/times', ok: false }),
      expect.objectContaining({ reader: 'schedule', url: 'https://shul.example/times', ok: false }),
    ])
  })

  // Dec 22: an exam run lost a whole page (35 lines) to one call that ran
  // out of time. The limit is longer; a failure of the service's is asked
  // once more; a refusal and a timeout are not.
  it('asks once more after the service fails, not after a refusal or a timeout', async () => {
    const answer = () => new Response(JSON.stringify({ choices: [{ message: { content: '{"times":[]}' } }] }))
    const flaky = vi.fn().mockImplementationOnce(async () => new Response('{}', { status: 503 })).mockImplementation(async () => answer())
    await expect(readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: flaky, newId: id })).resolves.toBeTruthy()
    expect(flaky).toHaveBeenCalledTimes(2)
    const busy = vi.fn().mockImplementationOnce(async () => new Response('{}', { status: 429 })).mockImplementation(async () => answer())
    await readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: busy, newId: id })
    expect(busy).toHaveBeenCalledTimes(2)
    const refused = vi.fn().mockImplementation(async () => new Response('{}', { status: 401 }))
    await expect(readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: refused })).rejects.toThrow(/401/)
    expect(refused).toHaveBeenCalledTimes(1)
    const slow = vi.fn().mockImplementation(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    })
    await expect(readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: slow })).rejects.toThrow(/timeout/)
    expect(slow).toHaveBeenCalledTimes(1)
    expect(READER_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000)
  })

  it('asks the model and tidies its answer, never echoing its error', async () => {
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ times: [{ tefillah: 'mincha', on: ['2026-09-26'], time: '6:35pm', quote: 'Mincha 6:35' }] }) } }] })))
    expect((await readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: ok, newId: id })).times).toHaveLength(1)
    const bad = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Incorrect API key provided: sk-abc***' } }), { status: 401 }))
    await expect(readSchedule({ text }, sukkos, 'K', { apiKey: 'k', fetchImpl: bad })).rejects.toThrow(/^Schedule reader: 401$/)
  })
})

// ── A shul's regular times ──────────────────────────────────────────────────

const DAYS = {
  today: '2026-10-08',
  days: ['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11'].map((date) => ({ date, names: date === '2026-10-10' ? ['Parashat Bereshit'] : [] })),
}
const POST = 'Shabbos Bereishis\nCandle lighting 6:12\nMincha/Maariv 6:12\nShacharis 9:00\nMincha/Maariv 5:59\nShabbos ends 7:09'

describe('reading a shul’s regular times', () => {
  // Nov 5: its own group and Zoom, from the message, never one made up.
  it('gives a minyan the group and join link the message writes out, and no other', () => {
    const text = 'Maariv 8:00pm, only if we have ten. Sign up: https://chat.whatsapp.com/Ab12Cd34Ef56Gh\nMincha 1:30pm on Zoom https://us02web.zoom.us/j/8123456789'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'maariv', days: ['mon'], time: '8:00pm', quote: 'Maariv 8:00pm', signUpLink: 'https://chat.whatsapp.com/Ab12Cd34Ef56Gh' },
          { tefillah: 'mincha', days: ['mon'], time: '1:30pm', quote: 'Mincha 1:30pm', joinLink: 'https://us02web.zoom.us/j/8123456789', signUpLink: 'https://chat.whatsapp.com/MadeUp12345' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.signUp ?? null, t.signUpLink ?? null, t.joinLink ?? null])).toEqual([
      // A group link is a sign-up minyan's.
      ['maariv', true, 'https://chat.whatsapp.com/Ab12Cd34Ef56Gh', null],
      ['mincha', null, null, 'https://us02web.zoom.us/j/8123456789'],
    ])
    const [system] = regularMessages({ text }, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('"signUpLink"')
    expect(system.content).toContain('"joinLink"')
    // Shomrai Emunah, Dec 19: two minyanim at one time, told apart by room.
    expect(system.content).toMatch(/two minyanim at one time.*notes/i)
    expect(system.content).toMatch(/Give a room only then, never on every minyan/)
    expect(system.content).toMatch(/never a code alone/)
    expect(system.content).not.toMatch(/A room in the shul's own building \("in the chapel", "downstairs"\) is the shul itself: leave it out\./)
  })

  // West Hempstead, Dec 19: "Today's Calendar" (Shabbos ends 5:09) beside a
  // "Shabbat Day" box ending 5:13, read on a Saturday as both today's.
  it('gives each Friday’s candle lighting and each Shabbos’s end, to date an undated Shabbos box', () => {
    const days = {
      today: '2026-12-19',
      days: [
        { date: '2026-12-19', names: ['Parashat Vayigash'], zmanim: { havdalah: 17 * 60 + 9 } },
        { date: '2026-12-25', names: [], zmanim: { candleLighting: 16 * 60 + 7 } },
        { date: '2026-12-26', names: ['Parashat Vayechi'], zmanim: { havdalah: 17 * 60 + 13 } },
      ],
    }
    const [system] = regularMessages({ text: 'Shabbat Day\nMaariv & Shabbat Ends : 5:13pm' }, days, 'Young Israel of West Hempstead') as { content: string }[]
    expect(system.content).toContain('2026-12-19 (Sat Dec 19): Parashat Vayigash [Shabbos ends about 5:09 PM]')
    expect(system.content).toContain('[candle lighting about 4:07 PM]')
    expect(system.content).toContain('[Shabbos ends about 5:13 PM]')
    expect(system.content).toMatch(/that box is next Shabbos, never a second set for today/)
    expect(system.content).toMatch(/compare which is later, never which is nearest/)
  })

  // New Rochelle, Dec 19: its month calendar came back with 80 times and
  // stopped at Dec 30, two of the six weeks a shul page is read for.
  it('keeps six weeks of a busy calendar, not the first 80 times', () => {
    const dates = Array.from({ length: 42 }, (_, i) => new Date(Date.parse('2026-12-20T12:00:00Z') + i * 86_400_000).toISOString().slice(0, 10))
    const times = dates.flatMap((date, i) => ['6:30am', '7:00am', '8:00am', '4:10pm', '8:00pm', '9:00pm', '9:30pm'].map((time, j) => ({
      tefillah: j < 3 ? 'shacharis' : j === 3 ? 'mincha' : 'maariv', date, time, quote: `${time} minyan ${i}`,
    })))
    const text = times.map((t) => t.quote).join('\n')
    const r = tidyRegularReading({ kind: 'week', times }, { text }, { today: '2026-12-20', days: dates.map((date) => ({ date, names: [] })) }, id)
    expect(r.times).toHaveLength(times.length)
  })

  // Sons of Israel, Dec 4: under "Weekdays", beside "Sundays: 7:00am" and
  // "Weekdays: 6:45am", "MINCHA/MAARIV Approximately 15 minutes before
  // shkiah" came back Monday to Friday, and Sunday's was proposed off.
  it('tells the reader a Weekdays section with Sunday times includes Sunday', () => {
    const [system] = regularMessages({ text: 'Weekdays\nSundays: 7:00am\nWeekdays: 6:45am\nMINCHA/MAARIV\nApproximately 15 minutes before shkiah' }, DAYS, 'Sons of Israel') as { content: string }[]
    expect(system.content).toContain('that gives Sunday times')
    expect(system.content).toMatch(/without days of their own are Sunday to Friday/)
  })

  // Young Israel of Teaneck, Dec 19: its home page's "Davening Times" box,
  // weekday lines with no dates under "Shabbat Vayigash / Candle Lighting
  // 12/18", came back a week (every date past, nothing kept) three reads
  // in four, the usual times the fourth.
  it('tells the reader weekday lines under a parsha are the usual times', () => {
    const [system] = regularMessages({ text: 'Shabbat Vayigash\nCandle Lighting 12/18 4:12 PM\nDavening Times\nShacharis- M/TH 6:20/7:05/8:00 AM (BM)' }, DAYS, 'Young Israel of Teaneck') as { content: string }[]
    expect(system.content).toContain('Weekday lines are a week\'s only under a heading that dates the weekdays')
    expect(system.content).toMatch(/A parsha, "This Shabbos" or a candle-lighting date dates only Shabbos/)
  })

  // Young Israel of Hillcrest, Dec 19: its December calendar, a box for
  // each date, came back as dated days some reads and as usual times
  // guessed from the month others (17 to 26 lines).
  it('tells the reader a calendar by date is a week, never the usual times', () => {
    const [system] = regularMessages({ text: 'December 2026\n19 Shacharit 7:15, 8:00' }, DAYS, 'Young Israel of Hillcrest') as { content: string }[]
    expect(system.content).toMatch(/A calendar laid out by date .* is "week"/)
    expect(system.content).toContain('Never read the usual times from a calendar')
    // Its Mon–Thu band was put on Friday one read in four.
    expect(system.content).toContain('says nothing of Friday')
    // Dec 20: its band under Sun 27 to Thu 31 was left off Sunday, whose
    // box has an early Mincha, 3 reads of 3; and one read of 3 copied
    // Friday the 25th onto Jan 1, a date the December calendar hasn't got.
    expect(system.content).toContain('A date it runs under keeps its other times as well')
    expect(system.content).toContain('gives the same service in its own box keeps its own instead')
    expect(system.content).toContain('A calendar gives only the dates it has a box for')
  })

  // The same calendar, read on Saturday the 19th with the days from
  // Sunday the 13th listed as "the days ahead".
  it('marks the days already over', () => {
    const days = { today: '2026-12-19', days: ['2026-12-18', '2026-12-19'].map((date) => ({ date, names: [] })) }
    const [system] = regularMessages({ text: 'Shacharit 7:15' }, days, 'Young Israel of Hillcrest') as { content: string }[]
    expect(system.content).toMatch(/2026-12-18 \([^)]*\) \(past\)/)
    expect(system.content).not.toMatch(/2026-12-19 \([^)]*\) \(past\)/)
    // An old message still reads "this Shabbos" from the day it was sent.
    const [old] = regularMessages({ text: 'Shacharit 7:15' }, { ...days, sentOn: '2026-12-18' }, 'Young Israel of Hillcrest') as { content: string }[]
    expect(old.content).not.toContain('(past)')
  })

  it('reads a mark beside a time, "5:05(S)", as that minyan\'s note', () => {
    const text = 'Shachari 7:15,\n8:00, 8:45(S), 8:45AM\nMa’ariv\n5:05(S), 5:10PM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['sat'], time: '8:45(S)', quote: '8:45(S)' },
          { tefillah: 'shacharis', days: ['sat'], time: '8:45AM', quote: '8:45AM' },
          { tefillah: 'maariv', days: ['sat'], time: '5:05(S)', quote: '5:05(S)' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.notes ?? null])).toEqual([
      ['8:45am', '(S)'],
      ['8:45AM', null],
      ['5:05pm', '(S)'],
    ])
  })

  // Kol Tzedek's calendar, Nov 5: the AI took "Online-Only" and "Hybrid"
  // for the services' names, and the week said neither.
  it('keeps how a dated service is held when its own line says so', () => {
    const text = 'Events\n2026-10-09 (Fri) 6:30 PM–8:00 PM: Online-Only Friday Night Kabbalat Shabbat Services\n2026-10-10 (Sat) 10:00 AM–12:30 PM: Hybrid Shabbat Morning Services\n2026-10-11 (Sun) 9:00 AM Shacharit'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-09',
        to: '2026-10-11',
        times: [
          { tefillah: 'kabbalas_shabbos', date: '2026-10-09', time: '6:30pm', quote: '2026-10-09 (Fri) 6:30 PM', notes: 'until 8:00 PM' },
          { tefillah: 'shacharis', date: '2026-10-10', time: '10:00am', quote: '2026-10-10 (Sat) 10:00 AM', notes: 'Hybrid' },
          { tefillah: 'shacharis', date: '2026-10-11', time: '9:00am', quote: '2026-10-11 (Sun) 9:00 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.notes ?? null)).toEqual(['Online only; until 8:00 PM', 'Hybrid', null])
    const [system] = regularMessages({ text }, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('"Online-Only Friday Night Services" gives "Online only"')
  })

  // Shomrai Emunah, Dec 18: two Shabbos Shacharis at 9:15, each named.
  it('keeps two minyanim at one time that say which they are', () => {
    const text = 'Shabbos Shacharis: Main Shul 9:15 AM. Youth Minyan 9:15 AM. Shacharis 9:15 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['sat'], time: '9:15am', quote: 'Main Shul 9:15 AM', notes: 'Main Shul' },
          { tefillah: 'shacharis', days: ['sat'], time: '9:15am', quote: 'Youth Minyan 9:15 AM', notes: 'Youth Minyan' },
          // The same time again, with nothing to tell it apart: the summary's.
          { tefillah: 'shacharis', days: ['sat'], time: '9:15am', quote: 'Shacharis 9:15 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.notes ?? null)).toEqual(['Main Shul', 'Youth Minyan'])
  })

  // Shomrai Emunah, Dec 18: "Mincha/Maariv 4:30pm" twice on Friday, under
  // two places, came back twice with nothing else apart, and was one.
  it('keeps a dated line as often as the page writes it, and no more', () => {
    const days = { today: '2026-12-18', days: [{ date: '2026-12-18', names: [] }] }
    const time = { tefillah: 'mincha_maariv', date: '2026-12-18', time: '4:30pm', quote: 'Mincha/Maariv 4:30pm' }
    const read = (text: string) =>
      tidyRegularReading({ kind: 'week', from: '2026-12-18', to: '2026-12-18', times: [time, time, time] }, { text }, days, id).times.length
    expect(read('Main Shul\nMincha/Maariv 4:30pm\nBeis Midrash\nMincha/Maariv 4:30pm')).toBe(2)
    expect(read('Mincha/Maariv 4:30pm')).toBe(1)
    // Shomrai's own page: the line goes on to say where.
    expect(read('Shacharis 7:30am\nMincha/Maariv 4:30pm Belonofsky Sanctuary\nMincha/Maariv 4:30pm Small Beis Medrash\nMaariv 7:30pm')).toBe(2)
  })

  // Great Neck's "Mincha and Kabbalat Shabbat 4:10pm" came back as Mincha,
  // Mincha & Maariv and Kabbalas Shabbos on three of its pages (Dec 18).
  // The user, Dec 18: name it the way the shul's own line does, from a
  // fixed set of names.
  it("names an evening minyan by its line's own words", () => {
    const days = { today: '2026-12-17', days: [{ date: '2026-12-18', names: [] }] }
    const read = (tefillah: string, quote: string) =>
      tidyRegularReading({ kind: 'week', from: '2026-12-18', to: '2026-12-18', times: [{ tefillah, date: '2026-12-18', time: '4:10pm', quote }] }, { text: quote }, days, id).times[0]?.tefillah
    expect(read('mincha', 'Mincha and Kabbalat Shabbat 4:10pm')).toBe('mincha_kabbalas_shabbos')
    // The user, Dec 23: "name all three".
    expect(read('mincha_maariv', 'Mincha / Kabbalat Shabbat / Ma’ariv 4:10pm')).toBe('mincha_kabbalas_shabbos_maariv')
    expect(read('kabbalas_shabbos', 'Mincha & Kabbalas Shabbos : 4:10pm')).toBe('mincha_kabbalas_shabbos')
    expect(read('mincha_maariv', 'Kabbalat Shabbat 4:10pm')).toBe('kabbalas_shabbos')
    // The user, Dec 23: "Name both".
    expect(read('mincha_maariv', 'Kabbalat Shabbat & Maariv 4:10pm')).toBe('kabbalas_shabbos_maariv')
    expect(read('kabbalas_shabbos', '6:00pm Kabbalat Shabbat & Ma’ariv'.replace('6:00', '4:10'))).toBe('kabbalas_shabbos_maariv')
    expect(read('kabbalas_shabbos', 'Mincha 4:10pm')).toBe('mincha')
    expect(read('mincha', 'Mincha/Maariv 4:10pm')).toBe('mincha_maariv')
    // A line that names no prayer, or two times, leaves the AI's name.
    expect(read('kabbalas_shabbos', 'Friday Night Services 4:10pm')).toBe('kabbalas_shabbos')
    expect(read('mincha', 'Mincha 4:10pm Maariv 5:00pm')).toBe('mincha')
  })

  // Great Neck's home page, Dec 18: "Early Minyan (Beit Midrash) : 7:30am"
  // came back as Mincha. A minyan in the morning whose line names no
  // afternoon or evening prayer is Shacharis.
  it('reads an unnamed morning minyan as Shacharis', () => {
    const days = { today: '2026-12-18', days: [{ date: '2026-12-19', names: [] }] }
    const read = (tefillah: string, time: string, quote: string) =>
      tidyRegularReading({ kind: 'week', from: '2026-12-19', to: '2026-12-19', times: [{ tefillah, date: '2026-12-19', time, quote }] }, { text: quote }, days, id).times[0]?.tefillah
    expect(read('mincha', '7:30am', 'Early Minyan (Beit Midrash) : 7:30am')).toBe('shacharis')
    expect(read('mincha', '11:45am', 'Early Mincha : 11:45am')).toBe('mincha')
    expect(read('mincha', '1:30pm', 'Minyan : 1:30pm')).toBe('mincha')
  })

  // Great Neck's home page, Dec 18: Shabbos in "Tomorrow's Calendar" and
  // again in a "Friday Night / Shabbat Day" box. A box shown twice is one
  // schedule, not two minyanim at every time.
  it('reads a box the page shows twice once', () => {
    const days = { today: '2026-12-18', days: [{ date: '2026-12-19', names: [] }] }
    const time = { tefillah: 'shacharis', date: '2026-12-19', time: '9:00am', quote: 'Shacharit : 9:00am' }
    const box = 'Early Minyan : 7:30am\nContemporary Topics in Halacha : 8:25am\nShacharit : 9:00am\nMincha : 4:00pm'
    const read = (text: string) =>
      tidyRegularReading({ kind: 'week', from: '2026-12-19', to: '2026-12-19', times: [time, time] }, { text }, days, id).times.length
    expect(read(`Tomorrow's Calendar\n${box}\nShabbat Day\n${box}`)).toBe(1)
    expect(read(`Shabbat Day\nShacharit : 9:00am\nMincha : 4:00pm\nTeen Minyan\nShacharit : 9:00am\nMaariv : 5:05pm`)).toBe(2)
  })

  // Bais Medrash of Cedarhurst, Dec 18: "Week of December 20" came back to
  // Shabbos the 26th, nine days with nothing on the last, and was dropped.
  it('keeps a week said to run past its last dated time', () => {
    const days = { today: '2026-12-18', days: ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map((date) => ({ date, names: [] })) }
    const text = 'Friday, December 18: Mincha: 4:21 PM\nMonday - Friday: 7:00 AM'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-12-18',
        to: '2026-12-26',
        times: [
          { tefillah: 'mincha', date: '2026-12-18', time: '4:21 PM', quote: 'Mincha: 4:21 PM' },
          { tefillah: 'shacharis', date: '2026-12-25', time: '7:00 AM', quote: 'Monday - Friday: 7:00 AM' },
        ],
      },
      { text },
      days,
      id,
    )
    expect([r.kind, r.from, r.to, r.times.length]).toEqual(['week', '2026-12-18', '2026-12-25', 2])
  })

  it('leaves a usual time’s note as the AI read it', () => {
    const text = 'Our Shabbat morning services are hybrid. Shabbat Shacharit 10:00 AM'
    const r = tidyRegularReading({ kind: 'schedule', times: [{ tefillah: 'shacharis', days: ['sat'], time: '10:00am', quote: 'Shabbat Shacharit 10:00 AM' }] }, { text }, DAYS, id)
    expect(r.times.map((t) => t.notes ?? null)).toEqual([null])
  })

  it('tells the AI the dates ahead and what they’re called', () => {
    const [system] = regularMessages({ text: POST }, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('2026-10-10 (Sat Oct 10): Parashat Bereshit')
    expect(system.content).toContain('Today is 2026-10-08')
  })

  it('reads a message sent days ago from the day it was sent, and keeps none of its past times', () => {
    // Sent Fri Oct 9, read Sun Oct 11: its "this Shabbos" was yesterday.
    const late = { today: '2026-10-11', sentOn: '2026-10-09', days: DAYS.days.slice(1) }
    const [system] = regularMessages({ text: POST }, late, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('the message was sent on 2026-10-09 (Fri Oct 9)')
    expect(system.content).toContain('2026-10-10 (Sat Oct 10): Parashat Bereshit')
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-09',
        to: '2026-10-10',
        times: [
          { tefillah: 'mincha_maariv', date: '2026-10-09', time: '6:12', quote: 'Mincha/Maariv 6:12' },
          { tefillah: 'shacharis', date: '2026-10-10', time: '9:00', quote: 'Shacharis 9:00' },
        ],
      },
      { text: POST },
      late,
      id,
    )
    expect(r.times).toEqual([])
    expect(r.kind).toBe('schedule')
  })

  it('reads a Shabbos post as that weekend, with bare times as the tefillah means them', () => {
    const r = tidyRegularReading(
      {
        kind: 'week',
        complete: true,
        title: 'Shabbos Bereishis',
        from: '2026-10-09',
        to: '2026-10-10',
        times: [
          { tefillah: 'mincha_maariv', date: '2026-10-09', time: '6:12', quote: 'Mincha/Maariv 6:12' },
          { tefillah: 'shacharis', date: '2026-10-10', time: '9:00', quote: 'Shacharis 9:00' },
          { tefillah: 'mincha_maariv', date: '2026-10-10', time: '5:59', quote: 'Mincha/Maariv 5:59' },
          // Not in the message: dropped.
          { tefillah: 'maariv', date: '2026-10-10', time: '7:20', quote: 'Maariv 7:20' },
        ],
      },
      { text: POST },
      DAYS,
      id,
    )
    expect(r).toMatchObject({ kind: 'week', complete: true, from: '2026-10-09', to: '2026-10-10', title: 'Shabbos Bereishis', season: null })
    expect(r.times.map((t) => `${t.date} ${t.tefillah} ${t.time}`)).toEqual([
      '2026-10-09 mincha_maariv 6:12pm',
      '2026-10-10 shacharis 9:00am',
      '2026-10-10 mincha_maariv 5:59pm',
    ])
  })

  it('reads a winter schedule: weekdays, rules from a zman, a one-off on its date', () => {
    const msg = 'Winter Schedule\nFriday: Mincha/Maariv at candle lighting\nShabbos: Shacharis 9:00am · Mincha/Maariv 30 min before shkiah\nThanksgiving, Thu Nov 26: Shacharis 8:00am'
    const days = DAYS
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        complete: true,
        season: 'winter',
        times: [
          { tefillah: 'mincha_maariv', days: ['fri'], time: 'at candle lighting', quote: 'Mincha/Maariv at candle lighting' },
          { tefillah: 'mincha_maariv', days: ['sat'], time: '30 min before shkiah', quote: 'Mincha/Maariv 30 min before shkiah' },
          { tefillah: 'shacharis', days: ['thu'], date: '2026-11-26', occasion: 'Thanksgiving', time: '8:00am', quote: 'Thu Nov 26: Shacharis 8:00am' },
          { tefillah: 'shacharis', days: ['funday'], time: '9:00am', quote: 'Shacharis 9:00am' },
        ],
      },
      { text: msg },
      days,
      id,
    )
    expect(r).toMatchObject({ kind: 'schedule', season: 'winter', from: null, to: null })
    expect(r.times.map((t) => [t.days, t.date, t.time, t.anchor, t.offsetMinutes, t.occasion])).toEqual([
      [['fri'], undefined, 'At Candle Lighting', 'candle_lighting', 0, undefined],
      [['sat'], undefined, '30 min before Sunset', 'sunset', -30, undefined],
      [[], '2026-11-26', '8:00am', undefined, undefined, 'Thanksgiving'],
    ])
  })

  // The Little Shul's home page, Oct 23: "Next Shabbos Services will be:
  // Saturday, October 3rd / Saturday, November 7th", a month's first
  // Shabbos. The past date came back as next year's, a Sunday.
  it('takes a monthly service on the dates it names; a date off the weekday its words name is dropped', () => {
    const page = { text: 'Next Shabbos Services will be:\nSaturday, October 3rd\nSaturday, November 7th\nKabbalat Shabbat October 9\nServices are held the 1st Saturday of each month at 10:00 AM.' }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', date: '2027-10-03', time: '10:00 AM', quote: 'Saturday, October 3rd' },
          { tefillah: 'shacharis', date: '2026-11-07', time: '10:00 AM', quote: 'Saturday, November 7th' },
          { tefillah: 'kabbalas_shabbos', date: '2026-10-09', time: '6:00 PM', quote: 'Kabbalat Shabbat October 9' },
          { tefillah: 'shacharis', days: ['sat'], time: '10:00 AM', quote: 'held the 1st Saturday of each month at 10:00 AM' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.date])).toEqual([
      ['shacharis', '2026-11-07'],
      ['kabbalas_shabbos', '2026-10-09'],
    ])
    const [system] = regularMessages(page, DAYS, 'The Little Shul') as { content: string }[]
    expect(system.content).toContain('Unless the message names its dates')
    // Dec 20: on Dec 20 the page's next dates were Jan 9 and Feb 6, past
    // the days listed, and it was read as a "week" highlight with no times.
    expect(system.content).toMatch(/each date it names from today on is a time with "date", even a date past the days above/)
    expect(system.content).toMatch(/the message is then "schedule"[^.]*never "week"/)
  })

  it('reads the same time given twice as one, on every day either gives', () => {
    const page = { text: 'Shabbat morning 10am\nShacharis: Shabbos 10 am, Sunday 10am' }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['sat'], time: '10am', quote: 'Shabbat morning 10am' },
          { tefillah: 'shacharis', days: ['sat', 'sun'], time: '10 am', quote: 'Shacharis: Shabbos 10 am, Sunday 10am' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times).toHaveLength(1)
    expect(r.times[0]).toMatchObject({ time: '10:00am', days: ['sat', 'sun'] })
  })

  // Young Israel of Teaneck, Dec 19: one Sunday time written "7:00 AM" in
  // one box and "7:00" in another was two minyanim.
  it('reads one time written two ways as one', () => {
    const page = { text: 'Shacharis -SUN 7:00/8:00/9:00 AM (MS)\nSunday 7:00, 8:00 & 9:00' }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['sun'], time: '7:00 AM', quote: 'Shacharis -SUN 7:00/8:00/9:00 AM (MS)' },
          { tefillah: 'shacharis', days: ['sun'], time: '7:00', quote: 'Sunday 7:00, 8:00 & 9:00' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times).toHaveLength(1)
  })

  // Mekor's newsletter, Oct 23: weekday minyanim footnoted "held when there
  // is sufficient interest", and Mikveh Israel's Mincha listed as theirs.
  it('asks which minyanim need enough people, and which are held somewhere else', () => {
    const [system] = regularMessages({ text: POST }, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('"signUp": true when the message says this minyan is held only if enough people')
    expect(system.content).toContain('"where": when the message says this minyan is held somewhere other than the shul itself')
  })

  it('keeps which minyanim need enough people, and where one is held, through tidying', () => {
    const msg = 'Weekday Minyanim\n2:00pm Mincha at 1818 Market or Mikveh Israel*\n5:45pm Mincha followed by Maariv*\n* Held when there is sufficient interest'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-08',
        to: '2026-10-08',
        times: [
          { tefillah: 'mincha', date: '2026-10-08', time: '2:00pm', where: '1818 Market or Mikveh Israel', signUp: true, quote: '2:00pm Mincha at 1818 Market' },
          // The AI's "followed by" as two times: one Mincha & Maariv, still sign-up.
          { tefillah: 'mincha', date: '2026-10-08', time: '5:45pm', quote: '5:45pm Mincha followed by Maariv' },
          { tefillah: 'maariv', date: '2026-10-08', time: '5:45pm', signUp: true, quote: '5:45pm Mincha followed by Maariv' },
          { tefillah: 'shacharis', date: '2026-10-08', time: '6:45am', signUp: 'yes', where: '', quote: 'Weekday Minyanim' },
        ],
      },
      { text: msg },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.time, t.signUp, t.where])).toEqual([
      ['mincha', '2:00pm', true, '1818 Market or Mikveh Israel'],
      ['mincha_maariv', '5:45pm', true, undefined],
      ['shacharis', '6:45am', undefined, undefined],
    ])
  })

  // Dec 18 trial: Young Israel of Woodmere's "Mincha-Maariv for the week
  // of December 13" and Young Israel of Riverdale's table by week came
  // back as every week's times.
  it('never takes a time whose own words name a date as the usual times', () => {
    const page = {
      text: [
        'Daily Weekday Mincha: 1:00pm and 3:00pm',
        'Mincha-Maariv for the week of December 13 at 4:20pm',
        'December 19 4:10 3:30 4:00 5:15 4:20',
        'Sunday Mincha: 1:00pm, 2:00pm',
      ].join('\n'),
    }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '1:00pm', quote: 'Daily Weekday Mincha: 1:00pm and 3:00pm' },
          { tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], time: '4:20pm', quote: 'Mincha-Maariv for the week of December 13 at 4:20pm' },
          { tefillah: 'mincha', days: ['sat'], time: '4:00', season: 'winter', quote: 'December 19 4:10 3:30 4:00 5:15 4:20' },
          { tefillah: 'mincha', days: ['sun'], time: '2:00pm', quote: 'Sunday Mincha: 1:00pm, 2:00pm' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.tefillah} ${t.time}`)).toEqual(['mincha 1:00pm', 'mincha 2:00pm'])
    // And the AI is told how a table by week, and a footnote, are read.
    const [system] = regularMessages(page, DAYS, 'Young Israel of Riverdale') as { content: string }[]
    expect(system.content).toMatch(/row for each date or week[^\n]*"week"/)
    expect(system.content).toMatch(/footnote mark[^\n]*never on Friday/)
  })

  it('works out a time counted from another of the message’s times, and leaves out one it can’t', () => {
    const page = { text: '** Early Mincha - 2:30 PM; Sephardi - 5 minutes before listed time\nShabbos Mincha 4:25 PM' }
    const r = tidyRegularReading(
      {
        kind: 'week',
        times: [
          { tefillah: 'mincha', date: '2026-10-10', time: '4:25 PM', quote: 'Shabbos Mincha 4:25 PM' },
          { tefillah: 'mincha', date: '2026-10-10', time: '5 minutes before listed time', where: 'Sephardi', quote: 'Sephardi - 5 minutes before listed time' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.where ?? null])).toEqual([['4:25 PM', null], ['4:20 PM', 'Sephardi']])
    // With nothing on that day to count from, or two times to choose
    // between, it's no time anyone can come at.
    const none = tidyRegularReading(
      { kind: 'week', times: [{ tefillah: 'mincha', date: '2026-10-09', time: '5 minutes before listed time', quote: 'Sephardi - 5 minutes before listed time' }, { tefillah: 'mincha', date: '2026-10-10', time: '4:25 PM', quote: 'Shabbos Mincha 4:25 PM' }] },
      page,
      DAYS,
      id,
    )
    expect(none.times.map((t) => t.time)).toEqual(['4:25 PM'])
    // Dec 20: never from another time in its own footnote. Shomrai
    // Emunah's Shabbos had the footnote's Early Mincha beside the
    // column's, and the Sephardi Mincha was dropped on every round.
    const sheet = { text: 'Shabbos Mincha** 4:30 PM\n* Friday Mincha –Sephardi - 5 minutes before listed time\n** Early Mincha - 2:30 PM; Sephardi - 5 minutes before listed time; regular Mincha 15 minutes earlier when there is a Shalosh Seudos.' }
    const shabbos = tidyRegularReading(
      {
        kind: 'week',
        times: [
          { tefillah: 'mincha', date: '2026-10-10', time: '2:30 PM', notes: 'Early Mincha', quote: 'Early Mincha - 2:30 PM' },
          { tefillah: 'mincha', date: '2026-10-10', time: '5 minutes before listed time', quote: 'Sephardi - 5 minutes before listed time' },
          { tefillah: 'mincha', date: '2026-10-10', time: '4:30 PM', quote: 'Shabbos Mincha** 4:30 PM' },
        ],
      },
      sheet,
      DAYS,
      id,
    )
    expect(shabbos.times.map((t) => [t.time, t.where ?? null])).toEqual([['2:30 PM', null], ['4:25 PM', 'Sephardi'], ['4:30 PM', null]])
    // A PDF has no text to tell the footnote's lines by: the AI names the
    // listed time it counts from, and only a time of that day is taken.
    const pdf = (named: string) =>
      tidyRegularReading(
        {
          kind: 'week',
          times: [
            { tefillah: 'mincha', date: '2026-10-10', time: '2:30 PM', quote: 'Early Mincha - 2:30 PM' },
            { tefillah: 'mincha', date: '2026-10-10', time: `5 minutes before listed time${named}`, quote: 'Sephardi - 5 minutes before listed time' },
            { tefillah: 'mincha', date: '2026-10-10', time: '4:30 PM', quote: 'Shabbos Mincha** 4:30 PM' },
          ],
        },
        { pdf: 'x' },
        DAYS,
        id,
      ).times.map((t) => t.time)
    expect(pdf(' [4:30 PM]')).toEqual(['2:30 PM', '4:25 PM', '4:30 PM'])
    expect(pdf(' [5:00 PM]')).toEqual(['2:30 PM', '4:30 PM'])
    expect(pdf('')).toEqual(['2:30 PM', '4:30 PM'])
    // And the AI is told a footnote can name several minyanim, and that a
    // weekday column in a table by week is never Shabbos's.
    const [system] = regularMessages(sheet, DAYS, 'Young Israel Shomrai Emunah') as { content: string }[]
    expect(system.content).toMatch(/A footnote can name several minyanim[^\n]*a Sephardi Mincha at "5 minutes before listed time \[4:30 PM\]"[^\n]*in brackets/)
    expect(system.content).toMatch(/column of weekday times \("Weekly Mincha"[^\n]*never Shabbos's[^\n]*"Week Of December 26"[^\n]*leave that column out/)
    // The usual times too, the AI's "where" left out: the quote names it.
    const usual = tidyRegularReading(
      { times: [{ tefillah: 'mincha', days: ['sun', 'mon'], time: '1:45 PM', quote: 'Mincha 1:45 PM' }, { tefillah: 'mincha', days: ['sun'], time: '10 minutes after listed time', quote: 'Sephardi - 10 minutes after listed time' }] },
      { text: 'Mincha 1:45 PM\nSephardi - 10 minutes after listed time' },
      DAYS,
      id,
    )
    expect(usual.times.map((t) => [t.time, t.where ?? null])).toEqual([['1:45 PM', null], ['1:55 PM', 'Sephardi']])
  })

  // Dec 20: West Hempstead's weekday Mincha/Maariv was dropped on every run
  // (taken for a time counted from another minyan's), its "Holidays" (Yom
  // Tov) were read as legal holidays, and Hollywood Beach's minyanim with
  // no clock time were left out.
  it('keeps a time counted from a zman it can’t work out, Yom Tov days, and a minyan with no time', () => {
    const page = {
      text: [
        'MINCHA & MAARIV',
        'Approximately 15 minutes before the earliest sunset of the week',
        'Shacharit',
        '9:00 am',
        'MON – THURS MINCHAH: Confirm by phone. Minyan is not always a certainty.',
      ].join('\n'),
    }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'Approximately 15 minutes before the earliest sunset of the week', quote: 'Approximately 15 minutes before the earliest sunset of the week' },
          { tefillah: 'shacharis', days: ['sat', 'yom_tov'], time: '9:00 am', quote: 'Shacharit\n9:00 am' },
          { tefillah: 'mincha', days: ['mon', 'tue', 'wed', 'thu'], time: 'Confirm by phone', notes: 'Minyan is not always a certainty.', quote: 'MON – THURS MINCHAH: Confirm by phone.' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.tefillah} ${t.days.join(',')} ${t.time}`)).toEqual([
      'mincha_maariv sun,mon,tue,wed,thu Approximately 15 minutes before the earliest sunset of the week',
      'shacharis sat,yom_tov 9:00 am',
      'mincha mon,tue,wed,thu Confirm by phone',
    ])
    const [system] = regularMessages(page, DAYS, 'Young Israel of West Hempstead') as { content: string }[]
    expect(system.content).toMatch(/yom_tov \(Yom Tov[^\n]*"Holidays" beside "Secular Holidays"/)
    expect(system.content).toMatch(/A minyan the message names with no time[^\n]*still an entry/)
  })

  // The Oct 21 shul pages dry run: what a website says that isn't a weekly
  // minyan, read as one.
  it('leaves out what isn’t the shul’s weekly davening: a monthly service, a call, a class', () => {
    const page = {
      text: [
        'Once per month on Fridays at 5:45 pm and once per month on Saturdays at 11:15 am, we hold a Young Families Shabbat service.',
        'Daily at 1:00 PM; to participate, dial (773) 377-9170.',
        'Join Rabbi Gotlib Tuesdays at 7:00 PM for a study of Pathways to God.',
        'Kabbalat Shabbat Fridays 6:00pm',
      ].join('\n'),
    }
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'other', days: ['fri'], time: '5:45 pm', notes: 'Young Families Shabbat service', quote: 'Once per month on Fridays at 5:45 pm' },
          { tefillah: 'other', days: ['sat'], time: '11:15 am', notes: 'Young Families Shabbat service', quote: 'once per month on Saturdays at 11:15 am' },
          { tefillah: 'other', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], time: '1:00 PM', notes: 'Tehillim', quote: 'Daily at 1:00 PM' },
          { tefillah: 'other', days: ['tue'], time: '7:00 PM', notes: 'Study with Rabbi Gotlib', quote: 'Tuesdays at 7:00 PM' },
          { tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:00pm', quote: 'Kabbalat Shabbat Fridays 6:00pm' },
        ],
      },
      page,
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.tefillah} ${t.time}`)).toEqual(['kabbalas_shabbos 6:00pm'])
    // And the AI is told so.
    const [system] = regularMessages(page, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toMatch(/not held every week[^\n]*leave it out/)
  })

  it('a time given as a range is its start (Kesher’s “8:00 AM – 8:40 AM”)', () => {
    expect(asRegularTime('shacharis', '8:00 AM – 8:40 AM')).toEqual({ time: '8:00 AM' })
    expect(asRegularTime('kabbalas_shabbos', '6:00-7:15 pm')).toEqual({ time: '6:00pm' })
    expect(asRegularTime('shacharis', '9:30 – 10:30am')).toEqual({ time: '9:30am' })
    expect(asRegularTime('mincha', '11:30 to 1:00 pm')).toEqual({ time: '11:30am' })
    expect(asRegularTime('mincha', '12:30 until 1:00pm')).toEqual({ time: '12:30pm' })
  })

  // Kesher Israel's website, Oct 22: its Shabbos morning "Shabbat service"
  // was left out as "a program or an event".
  it('reads a morning “Shabbat service” as that day’s Shacharis, from its start', () => {
    const [system] = regularMessages({ text: POST }, DAYS, 'Kesher Israel') as { content: string }[]
    expect(system.content).toMatch(/"Shabbat service", "Shabbat morning service" or "Services"[^\n]*is that day's Shacharis \(shacharis\)/)
    expect(system.content).toMatch(/range \("9:00–11:30"\), "time" is the start \("9:00"\) and the end goes in "notes"/)
    // However the AI gives the range, the start is the time.
    expect(asRegularTime('shacharis', '9:00–11:30')).toEqual({ time: '9:00am' })
    expect(asRegularTime('shacharis', '9:00 - 11:30')).toEqual({ time: '9:00am' })
    // Not a bare "10-15", which could be minutes.
    expect(asRegularTime('mincha', '10-15')).toEqual({ time: '10-15' })
  })

  it('asks for a time given for one season to say so (Mekor’s “7:00 PM · Summer”)', () => {
    const [system] = regularMessages({ text: POST }, DAYS, 'Mekor Habracha') as { content: string }[]
    expect(system.content).toContain('"season": "summer" or "winter" for a time held in one season only')
    expect(system.content).toContain('A minyan with a summer time and a winter time is two entries')
  })

  // Mekor's website, Oct 21: Friday night "7:00 PM" in summer, "around
  // candle-lighting" in winter.
  const FRIDAY = 'Friday: Mincha / Kabbalat Shabbat / Ma’ariv 7:00 PM (Summer); around candle-lighting (Winter)'
  it('puts a time’s season in its note, where the guide reads it', () => {
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['fri'], time: '7:00 PM', season: 'summer', quote: 'Ma’ariv 7:00 PM (Summer)' },
          { tefillah: 'mincha_maariv', days: ['fri'], time: 'around candle-lighting', season: 'winter', notes: 'with Kabbalat Shabbat', quote: 'around candle-lighting (Winter)' },
          { tefillah: 'shacharis', days: ['sat'], time: '9:15am', season: 'spring', quote: 'Kabbalat Shabbat' },
        ],
      },
      { text: FRIDAY },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.anchor ?? null, t.notes ?? null])).toEqual([
      ['7:00 PM', null, 'Summer only'],
      ['At Candle Lighting', 'candle_lighting', 'Winter only- with Kabbalat Shabbat'],
      ['9:15am', null, null],
    ])
  })

  it('reads one Friday night minyan as one, however the AI splits it (Mekor, Oct 21)', () => {
    const at7 = (tefillah: string, season = 'summer') => ({ tefillah, days: ['fri'], time: '7:00 PM', season, quote: 'Ma’ariv 7:00 PM (Summer)' })
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          at7('mincha'),
          at7('kabbalas_shabbos'),
          at7('maariv'),
          at7('kabbalas_shabbos', 'winter'),
        ],
      },
      { text: FRIDAY },
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.days.join(',')} ${t.tefillah} ${t.notes ?? ''}`)).toEqual([
      'fri mincha_kabbalas_shabbos_maariv Summer only',
      'fri mincha_kabbalas_shabbos_maariv Winter only',
    ])
  })

  it('keeps the same time in two seasons as two times', () => {
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['fri'], time: '7:00 PM', season: 'summer', quote: 'Ma’ariv 7:00 PM (Summer)' },
          { tefillah: 'mincha_maariv', days: ['fri'], time: '7:00 PM', season: 'winter', quote: 'Ma’ariv 7:00 PM (Summer)' },
        ],
      },
      { text: FRIDAY },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.notes)).toEqual(['Summer only', 'Winter only'])
  })

  it('a "week" with no dates it can place is read as a schedule', () => {
    const r = tidyRegularReading({ kind: 'week', times: [{ tefillah: 'shacharis', days: ['sat'], time: '9:00am', quote: 'Shacharis 9:00' }] }, { text: POST }, DAYS, id)
    expect(r.kind).toBe('schedule')
  })

  // Dec 19, four shuls' own words: hours, "Shabbat ends", a footnote mark.
  it('reads a time an hour or more from its zman, and Shabbos ending as Havdalah', () => {
    expect(readZmanTime('1 hour before sunset')).toEqual({ anchor: 'sunset', offsetMinutes: -60 })
    expect(readZmanTime('~1 hr & 15 minutes before Shabbat ends')).toEqual({ anchor: 'havdalah', offsetMinutes: -75 })
    expect(readZmanTime('about 10 minutes after Shabbat ends')).toEqual({ anchor: 'havdalah', offsetMinutes: 10 })
    expect(readZmanTime('an hour and a half before the end of Shabbos')).toEqual({ anchor: 'havdalah', offsetMinutes: -90 })
    expect(readZmanTime('candlelighting*')).toEqual({ anchor: 'candle_lighting', offsetMinutes: 0 })
    expect(readZmanTime('Approximately 15 minutes before the earliest sunset of the week')).toBeNull()
    expect(asRegularTime('mincha', '1 hour before sunset')).toEqual({ time: formatAnchorRule('sunset', -60), anchor: 'sunset', offsetMinutes: -60 })
  })

  // Riverdale, St. Louis, West Hartford (Dec 19): a time for Rosh Chodesh,
  // fast days or legal holidays is a usual time of its own.
  it('keeps the days whose times stand in for the weekday’s', () => {
    const text = 'Rosh Chodesh: 6:20AM\nRosh Chodesh/Fast Days 6:30 am\nSundays & Legal Holidays* 8:00 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['rosh_chodesh'], time: '6:20AM', quote: 'Rosh Chodesh: 6:20AM' },
          { tefillah: 'shacharis', days: ['rosh_chodesh', 'fast_day'], time: '6:30 am', quote: 'Rosh Chodesh/Fast Days 6:30 am' },
          { tefillah: 'shacharis', days: ['sun', 'holiday', 'yom_tov'], time: '8:00 AM', quote: 'Legal Holidays* 8:00 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([['rosh_chodesh'], ['rosh_chodesh', 'fast_day'], ['sun', 'holiday']])
    const [system] = regularMessages({ text }, DAYS, 'Riverdale') as { content: string }[]
    expect(system.content).toMatch(/rosh_chodesh \(Rosh Chodesh\), yom_tov \([^\n]*\), fast_day/)
  })

  // Sons of Israel (Dec 20): "Rosh Chodesh and Chol HaMoed: 6:30am &
  // 8:15am" was filed as Yom Tov, which has no Shacharis at 6:30.
  it('never takes Chol HaMoed for Yom Tov', () => {
    const text = 'SHACHARIT\nRosh Chodesh and Chol HaMoed: 6:30am & 8:15am\nYom Tov and Chol HaMoed: 9:00am'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['rosh_chodesh', 'yom_tov'], time: '6:30am', quote: '6:30am' },
          { tefillah: 'shacharis', days: ['yom_tov'], time: '8:15am', quote: 'Chol HaMoed: 6:30am & 8:15am' },
          { tefillah: 'shacharis', days: ['yom_tov'], time: '9:00am', quote: 'Yom Tov and Chol HaMoed: 9:00am' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.days])).toEqual([['6:30am', ['rosh_chodesh']], ['9:00am', ['yom_tov']]])
    const [system] = regularMessages({ text }, DAYS, 'Sons of Israel') as { content: string }[]
    expect(system.content).toMatch(/Chol HaMoed is not Yom Tov/)
    expect(system.content).toMatch(/"the rest of the year"[^\n]*winter/)
    // Chabad of the Main Line (Dec 20): its Friday and Shabbos Mincha "at
    // candle lighting" came in one read of three.
    expect(system.content).toMatch(/A time given as a zman, with no clock time, is that minyan's time all the same, and its entry is never left out/)
  })

  // The Cherry Hill Community Kollel (Dec 22, judged): Friday's Mincha is
  // at the weekdays' time, on a line of its own, and was lost.
  it('Friday’s Mincha at the weekdays’ time, on its own line, is kept', () => {
    const text = 'Mincha Daily Sunday through Thursday\n1:45pm - מנחה\nMincha Friday\n1:45pm - מנחה (& 18 minutes before Sunset)'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '1:45pm', quote: 'Mincha Daily Sunday through Thursday 1:45pm' },
          { tefillah: 'mincha', days: ['fri'], time: '1:45pm', notes: '18 minutes before Sunset', quote: 'Mincha Friday 1:45pm' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days.join(','))).toEqual(['sun,mon,tue,wed,thu', 'fri'])
  })

  // The set-aside shuls, Dec 22: faults judged there, written here as
  // rules of their own on made-up pages (the reader is never fixed
  // against those pages).
  it('drops a line whose time says there is none; a time in words stays', () => {
    const text = 'Friday services this weekend are in person only\nShabbat Mincha: times change weekly\nMincha: post Shabbat lunch\nShacharit 9:00 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'other', date: DAYS.days[3].date, time: 'Not given', quote: 'Friday services this weekend are in person only' },
          { tefillah: 'mincha', days: ['sat'], time: 'Times change weekly', quote: 'Shabbat Mincha: times change weekly' },
          { tefillah: 'mincha', days: ['sat'], time: 'post Shabbat lunch', quote: 'Mincha: post Shabbat lunch' },
          { tefillah: 'shacharis', days: ['sat'], time: '9:00 AM', quote: 'Shacharit 9:00 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.tefillah} ${t.time}`)).toEqual(['mincha post Shabbat lunch', 'shacharis 9:00 AM'])
  })

  it('names an evening service as one: Friday night is Kabbalas Shabbos, an Evening Minyan is Maariv', () => {
    const text = 'Erev Shabbat Services at 7:00 pm\nEvening Minyan 6:15 PM\nEvening study with the rabbi 7:30 PM\nMorning services 7:00 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['fri'], time: '7:00 pm', quote: 'Erev Shabbat Services at 7:00 pm' },
          { tefillah: 'other', days: ['mon', 'tue'], time: '6:15 PM', quote: 'Evening Minyan 6:15 PM' },
          { tefillah: 'other', days: ['wed'], time: '7:30 PM', quote: 'Evening study with the rabbi 7:30 PM' },
          { tefillah: 'shacharis', days: ['mon', 'tue'], time: '7:00 AM', quote: 'Morning services 7:00 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    const got = r.times.map((t) => `${t.tefillah} ${t.days.join(',')} ${t.time}`)
    expect(got).toContain('kabbalas_shabbos fri 7:00 pm')
    expect(got).toContain('maariv mon,tue 6:15 PM')
    expect(got).toContain('shacharis mon,tue 7:00 AM')
    // A class the AI called Other is not a minyan because it is in the evening.
    expect(got.some((l) => l.startsWith('maariv wed'))).toBe(false)
    const [system] = regularMessages({ text }, DAYS, 'A Shul') as { content: string }[]
    expect(system.content).toMatch(/lists several congregations' or places' minyanim side by side[^\n]*give only the row or column named for this shul/)
    // A block under a date that has passed is over (Dec 22).
    expect(system.content).toMatch(/a day before today is over[^\n]*Never move its times to this week's Friday or Shabbos/)
    // Chabad of Northwest Philadelphia's "Shabbat Services Update (October 2026)" lost its Shabbos morning to the first wording.
    expect(system.content).toMatch(/a month or a year alone[^\n]*its times still stand/)
  })

  it('a quote of a table row’s name and one of its cells is the page’s; another row’s cell is not', () => {
    const table = 'Name\nSunday\nMonday - Friday\nShabbos\nOhr Chaim\n8:00\n6:45\n9:00\nBeis Yosef\n7:30\n6:15\n8:30'
    expect(quotedIn(table, 'Ohr Chaim 8:00')).toBe(true)
    expect(quotedIn(table, 'Ohr Chaim 6:45')).toBe(true)
    expect(quotedIn(table, 'Ohr Chaim 9:00')).toBe(true)
    expect(quotedIn(table, 'Ohr Chaim 6:15')).toBe(false)
    expect(quotedIn(table, 'Beis Yosef 6:45')).toBe(false)
    expect(quotedIn(table, 'Beis Yosef 8:30')).toBe(true)
  })

  // Young Israel of the Main Line (Dec 22, judged): "7:45 AM Hashkama @
  // YIML Shul" came back as Shabbos Mussaf in one reading of two.
  it('a Hashkama minyan the AI calls Mussaf is Shacharis; a Mussaf on its own line stays', () => {
    const text = '7:45 AM Hashkama @ YIML Shul\nHashkama Shacharit / Mussaf: 7:15 AM\nMussaf 10:30 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shabbos_mussaf', days: ['sat'], time: '7:45 AM', quote: '7:45 AM Hashkama @ YIML Shul' },
          { tefillah: 'shabbos_mussaf', days: ['sat'], time: '7:15 AM', quote: 'Hashkama Shacharit / Mussaf: 7:15 AM' },
          { tefillah: 'shabbos_mussaf', days: ['sat'], time: '10:30 AM', quote: 'Mussaf 10:30 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.time])).toEqual([
      ['shacharis', '7:45 AM'],
      ['shacharis', '7:15 AM'],
      ['shabbos_mussaf', '10:30 AM'],
    ])
  })

  // Mekor (Dec 22): the page has "Shacharit", "6:45 AM" and "Mon / Thu /
  // Rosh Chodesh / Fast days" on a line each. Two readings of three quoted
  // it as "Shacharis 6:45 AM", the reader's own spelling, and the line was
  // thrown out as words not on the page.
  it('a quote that spells the tefillah the reader’s way is still the page’s words; another time is not', () => {
    const text = 'Monday\nShacharit\n6:45 AM\nMon / Thu / Rosh Chodesh / Fast days\nMa\'ariv only\n6:30 PM\nWinter'
    expect(quotedIn(text, 'Shacharis 6:45 AM')).toBe(true)
    expect(quotedIn(text, 'Shacharis 6:45 AM Mon / Thu / Rosh Chodesh / Fast')).toBe(true)
    expect(quotedIn(text, 'Maariv only 6:30 PM')).toBe(true)
    expect(quotedIn(text, 'Shacharis 6:55 AM')).toBe(false)
    expect(quotedIn(text, 'Shacharis 6:30 PM')).toBe(false)
    expect(quotedIn(text, 'Mincha 6:45 AM')).toBe(false)
    const r = tidyRegularReading(
      { kind: 'schedule', times: [{ tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45 AM', quote: 'Shacharis 6:45 AM' }] },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.days])).toEqual([['shacharis', ['mon', 'thu']]])
  })

  // Kol Tzedek (Dec 22): "We hold two hybrid Friday night services per
  // month". The reader was told to leave such a service out, the user had
  // judged it right, and it came back in half the readings. The user: "a
  // tag for minyanim that aren't all the time".
  it('keeps a service not held every week, with a note that says so; never a program, and never beside its own dates', () => {
    const text = 'Friday Night Services 6:30 PM\nWe hold two hybrid Friday night services per month followed by tea and cookies.\nShabbat morning 10:00 AM every other Shabbos'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:30 PM', notes: 'We hold two hybrid Friday night services per month followed by tea and cookies.', quote: 'Friday Night Services 6:30 PM' },
          { tefillah: 'shacharis', days: ['sat'], time: '10:00 AM', quote: 'Shabbat morning 10:00 AM every other Shabbos' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    // Its own words when the note has them; the page's words for how often when they were only on its line.
    expect(r.times.map((t) => [t.tefillah, t.days, t.notes])).toEqual([
      ['kabbalas_shabbos', ['fri'], 'We hold two hybrid Friday night services per month followed by tea and cookies.'],
      ['shacharis', ['sat'], 'Every other Shabbos'],
    ])
    // Kol Tzedek's page as the AI read it: two Friday nights a month, the
    // dates of one monthly Shabbat Zimra among them, and a Tot Shabbat on
    // the 1st and 3rd Saturdays. The Friday night stays (the named dates
    // aren't all of it); the children's service is a program.
    const page = 'All Friday services begin at 6:30pm.\nWe hold two hybrid Friday night services per month followed by tea and cookies.\nShabbat Zimra: join us on Jan 15\nShabbat mornings 10am\nTot Shabbat 10 am, 1st and 3rd Saturdays of every month'
    const kt = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6:30pm', notes: 'Hybrid; two hybrid Friday night services per month', quote: 'All Friday services begin at 6:30pm.' },
          { tefillah: 'kabbalas_shabbos', date: '2027-01-15', time: '6:30pm', notes: 'Shabbat Zimra', quote: 'Shabbat Zimra: join us on Jan 15' },
          { tefillah: 'shacharis', days: ['sat'], time: '10am', quote: 'Shabbat mornings 10am' },
          { tefillah: 'shacharis', days: ['sat'], time: '10 am', notes: 'Tot Shabbat; 1st and 3rd Saturdays of every month', quote: 'Tot Shabbat 10 am, 1st and 3rd Saturdays of every month' },
        ],
      },
      { text: page },
      DAYS,
      id,
    )
    expect(kt.times.map((t) => [t.tefillah, t.date ?? t.days.join(','), t.notes ?? ''])).toEqual([
      ['kabbalas_shabbos', 'fri', 'Hybrid; two hybrid Friday night services per month'],
      ['kabbalas_shabbos', '2027-01-15', 'Shabbat Zimra'],
      ['shacharis', 'sat', ''],
    ])
    const [system] = regularMessages({ text }, DAYS, 'Kol Tzedek') as { content: string }[]
    expect(system.content).toMatch(/A service not held every week[^\n]*is still the shul's davening: give it on its weekday/)
  })

  // B'nai Jacob (Dec 22): "ROSH CHODESH, CHANUKAH, & FAST DAYS 6:20 & 7:30
  // AM" came back for Yom Tov too.
  it('never takes Chanukah or Purim for Yom Tov', () => {
    const text = 'SHACHARIS\nROSH CHODESH, CHANUKAH, & FAST DAYS 6:20 & 7:30 AM\nYom Tov 9:00 AM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['rosh_chodesh', 'yom_tov', 'fast_day'], time: '6:20am', quote: 'ROSH CHODESH, CHANUKAH, & FAST DAYS 6:20 & 7:30 AM' },
          { tefillah: 'shacharis', days: ['yom_tov'], time: '9:00am', quote: 'Yom Tov 9:00 AM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.days])).toEqual([['6:20am', ['rosh_chodesh', 'fast_day']], ['9:00am', ['yom_tov']]])
    const [system] = regularMessages({ text }, DAYS, 'B’nai Jacob') as { content: string }[]
    expect(system.content).toMatch(/neither are Chanukah or Purim/)
  })

  // Beth Zion-Beth Israel (Dec 22, the exam): read on a Sunday afternoon,
  // that morning's 9:00 minyan was left out by one reading in two.
  it('tells the reader today isn’t over', () => {
    const [system] = regularMessages({ text: '2026-12-20 (Sun) 9:00 AM: Sunday Morning Minyan' }, DAYS, 'BZBI') as { content: string }[]
    const all = (regularMessages({ text: 'x' }, DAYS, 'BZBI') as { content: string }[]).map((m) => m.content).join('\n')
    expect(`${system.content}\n${all}`).toMatch(/Today is not over: give every time it has, the ones earlier in the day too/)
  })

  // Bais Medrash of Ranchleigh's sheet (the exam, Dec 31): "4:15" on Shabbos, for a service the reader couldn't name, was shown as 4:15 AM.
  it('a time with no am or pm is the half its tefillah means, or is kept in the page’s words and never counted as the morning', () => {
    expect(['mincha', 'maariv', 'mincha_kabbalas_shabbos'].map((x) => bareClock(x as never, '4:15'))).toEqual(['4:15pm', '4:15pm', '4:15pm'])
    expect(bareClock('shacharis', '6:45')).toBe('6:45am')
    for (const x of ['other', 'megillah'] as const) expect(asRegularTime(x, '4:15')).toEqual({ time: '4:15 (am or pm not said)' })
    expect(asRegularTime('shacharis', '4:15')).toEqual({ time: '4:15 (am or pm not said)' })
    // No reader of a time takes it for one.
    expect(clockMinutes('4:15 (am or pm not said)')).toBeNull()
    // Said, or a clock of twenty-four hours: as it is.
    expect(['4:15 PM', '16:15', '12:30'].map((x) => bareClock('other', x))).toEqual([null, null, null])
  })

  it('knows the zmanim a time can be set from', () => {
    expect(readZmanTime('10 min after candle lighting')).toEqual({ anchor: 'candle_lighting', offsetMinutes: 10 })
    expect(readZmanTime('At Havdalah')).toEqual({ anchor: 'havdalah', offsetMinutes: 0 })
    expect(readZmanTime('15 minutes before shkia')).toEqual({ anchor: 'sunset', offsetMinutes: -15 })
    expect(readZmanTime('after kiddush')).toBeNull()
    expect(readZmanTime('about 18 min before candle lighting')).toEqual({ anchor: 'candle_lighting', offsetMinutes: -18 })
    // Only tefillos that move with a zman.
    expect(asRegularTime('shacharis', 'at candle lighting')).toEqual({ time: 'at candle lighting' })
    expect(asRegularTime('maariv', '12:30')).toEqual({ time: '12:30' })
    // The hour alone, as the guide writes it (Kol Tzedek's "10 am").
    expect(asRegularTime('shacharis', '10 am')).toEqual({ time: '10:00am' })
    expect(asRegularTime('maariv', '9 P.M.')).toEqual({ time: '9:00pm' })
    // With its minutes and dots (Mikveh Israel's calendar picture, Oct 21).
    expect(asRegularTime('shacharis', '9:00 A.M.')).toEqual({ time: '9:00am' })
    expect(asRegularTime('mincha', '2:00 p.m.')).toEqual({ time: '2:00pm' })
    expect(asRegularTime('mincha_maariv', 'around candle-lighting')).toMatchObject({ anchor: 'candle_lighting', offsetMinutes: 0 })
  })

  it('reads a rule in a sentence, with its hedge and full stop, as the rule the listing keeps', () => {
    // Sons of Israel's page (soicherryhill.org/tefillot, Oct 21): kept as
    // written, its weekday Mincha & Maariv was a "change" from the
    // listing's own 15 min before Sunset.
    expect(asRegularTime('mincha_maariv', 'Approximately 15 minutes before shkiah.')).toEqual({ time: '15 min before Sunset', anchor: 'sunset', offsetMinutes: -15 })
    expect(readSunsetTime('15 minutes before Shkiya')).toBe(-15)
    expect(readSunsetTime('10 min before the shkiyah.')).toBe(-10)
    expect(readSunsetTime('Approx. 20 minutes before sunset,')).toBe(-20)
    expect(readZmanTime('Within 10 minutes after candle-lighting.')).toEqual({ anchor: 'candle_lighting', offsetMinutes: 10 })
    expect(readZmanTime('5 minutes following havdala')).toEqual({ anchor: 'havdalah', offsetMinutes: 5 })
    expect(readZmanTime('approximately 18 minutes before candlelighting.')).toEqual({ anchor: 'candle_lighting', offsetMinutes: -18 })
    // "Within 10 minutes of" says neither before nor after: kept as written.
    expect(readZmanTime('Within 10 minutes of candle-lighting')).toBeNull()
    expect(readZmanTime('within 5 minutes of havdalah')).toBeNull()
    // Through the whole read, the long way written, not cut short.
    const page = 'Mincha & Maariv: Approximately 15 minutes before shkiah. Friday Mincha: Approximately 15 minutes before candle lighting.'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'Approximately 15 minutes before shkiah.', quote: 'Approximately 15 minutes before shkiah' },
          { tefillah: 'mincha', days: ['fri'], time: 'Approximately 15 minutes before candle lighting.', quote: 'Approximately 15 minutes before candle lighting' },
        ],
      },
      { text: page },
      DAYS,
      id,
    )
    expect(r.times.map(({ tefillah, time, anchor, offsetMinutes }) => ({ tefillah, time, anchor, offsetMinutes }))).toEqual([
      { tefillah: 'mincha_maariv', time: '15 min before Sunset', anchor: 'sunset', offsetMinutes: -15 },
      { tefillah: 'mincha', time: '15 min before Candle Lighting', anchor: 'candle_lighting', offsetMinutes: -15 },
    ])
  })

  it('asks the model and tidies its answer', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', times: [{ tefillah: 'shacharis', days: ['sat'], time: '9:00', quote: 'Shacharis 9:00' }] }) } }] }))
    const r = await readRegular({ text: POST }, DAYS, 'Mekor Habracha', { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, newId: id })
    expect(r.times[0]).toMatchObject({ days: ['sat'], time: '9:00am' })
  })

  // Sons of Israel, Nov 21–24: the same page, read four nights, came back
  // with a different minyan missing each time, and each was filed.
  it('the same words, kept from the last read, get the same reading without asking again', async () => {
    // Answers that differ, as the AI's did: the quote is the page's own.
    const answer = (day: string) => Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', times: [{ tefillah: 'shacharis', days: [day], time: '9:00', quote: 'Shacharis 9:00' }] }) } }] })
    const fetchImpl = vi.fn()
    for (const day of ['sun', 'sun', 'mon', 'tue', 'mon', 'wed']) fetchImpl.mockResolvedValueOnce(answer(day))
    const opts = { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, newId: id }
    const first = readingMemo(null)
    expect((await readRegular({ text: POST }, DAYS, 'SOI', { ...opts, memo: first })).times[0].days).toEqual(['sun'])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    // Read again the next day, the page unchanged: no new answer.
    const nextDay = readingMemo(first.used())
    expect((await readRegular({ text: POST }, { ...DAYS, today: '2026-10-14' }, 'SOI', { ...opts, memo: nextDay })).times[0].days).toEqual(['sun'])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(nextDay.used()).toEqual(first.used())
    // Other words are read afresh, and only what this read used is kept.
    // The two reads disagree (mon, tue), and a third (mon) decides.
    const changed = readingMemo(nextDay.used())
    expect((await readRegular({ text: `${POST}\nKiddush follows` }, DAYS, 'SOI', { ...opts, memo: changed })).times[0].days).toEqual(['mon'])
    expect(fetchImpl).toHaveBeenCalledTimes(5)
    // This week's reading of them, and their first reading whatever the week (sameWords).
    expect(Object.values(changed.used())).toHaveLength(2)
    expect(Object.keys(changed.used())).not.toEqual(Object.keys(first.used()))
    // No memo: asked once each time, as the paste box is.
    expect((await readRegular({ text: POST }, DAYS, 'SOI', opts)).times[0].days).toEqual(['wed'])
    expect(fetchImpl).toHaveBeenCalledTimes(6)
  })

  // Dec 28: the Add box's reading, which an admin checks, is asked once and
  // kept; the watch's first read of the same words then gives it back.
  it('a reading a person will check is asked once, kept, and given back to the watch without asking', async () => {
    const answer = (day: string) => Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', times: [{ tefillah: 'shacharis', days: [day], time: '9:00', quote: 'Shacharis 9:00' }] }) } }] })
    const fetchImpl = vi.fn()
    for (const day of ['sun', 'mon', 'tue']) fetchImpl.mockResolvedValueOnce(answer(day))
    const opts = { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, newId: id }
    const adding = readingMemo(null, { once: true })
    expect((await readRegular({ text: POST }, DAYS, 'SOI', { ...opts, memo: adding })).times[0].days).toEqual(['sun'])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    // The watch, with what Add kept: the same reading, nothing asked.
    const watch = readingMemo(adding.used())
    expect((await readRegular({ text: POST }, DAYS, 'SOI', { ...opts, memo: watch })).times[0].days).toEqual(['sun'])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(watch.once).toBeUndefined()
  })

  // Dec 27: eight pages read once, then three times a week later with
  // nothing changed. The usual times differed in 12 of 24.
  it('the same words read in a later week keep the usual times they were first given, and take only that week’s dated times', async () => {
    const answer = (times: unknown[]) => Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', times }) } }] })
    const usual = { tefillah: 'shacharis', days: ['sun'], time: '9:00', quote: 'Shacharis 9:00' }
    const fetchImpl = vi.fn()
    // The first week: two readings that agree.
    for (let i = 0; i < 2; i++) fetchImpl.mockResolvedValueOnce(answer([usual]))
    // A week later the AI gives Monday for the same line, and a dated time for the new week.
    const later = [{ ...usual, days: ['mon'] }, { tefillah: 'mincha', days: [], date: '2026-10-17', time: '5:50', quote: 'Mincha/Maariv 5:59' }]
    for (let i = 0; i < 2; i++) fetchImpl.mockResolvedValueOnce(answer(later))
    const opts = { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, newId: id }
    const first = readingMemo(null)
    await readRegular({ text: POST }, DAYS, 'SOI', { ...opts, memo: first })
    const nextWeek = { today: '2026-10-15', days: ['2026-10-15', '2026-10-16', '2026-10-17'].map((date) => ({ date, names: [] })) }
    const memo = readingMemo(first.used())
    const r = await readRegular({ text: POST }, nextWeek, 'SOI', { ...opts, memo })
    // Asked again, for the new week: four answers in all.
    expect(fetchImpl).toHaveBeenCalledTimes(4)
    expect(r.times.filter((t) => !t.date).map((t) => t.days)).toEqual([['sun']])
    expect(r.times.filter((t) => t.date).map((t) => t.date)).toEqual(['2026-10-17'])
    // And the week after that, still Sunday: the first reading is kept on.
    for (let i = 0; i < 2; i++) fetchImpl.mockResolvedValueOnce(answer([{ ...usual, days: ['tue'] }]))
    const third = await readRegular({ text: POST }, { today: '2026-10-22', days: [{ date: '2026-10-22', names: [] }] }, 'SOI', { ...opts, memo: readingMemo(memo.used()) })
    expect(third.times.map((t) => t.days)).toEqual([['sun']])
    // Other words are other words: read afresh, Tuesday and all.
    for (let i = 0; i < 2; i++) fetchImpl.mockResolvedValueOnce(answer([{ ...usual, days: ['tue'] }]))
    const changed = await readRegular({ text: `${POST}\nKiddush follows` }, nextWeek, 'SOI', { ...opts, memo: readingMemo(memo.used()) })
    expect(changed.times.map((t) => t.days)).toEqual([['tue']])
  })

  // Dec 20, the Philly trial: single reads now and then gave Sons of
  // Israel's Sunday-Thursday as Monday-Thursday, and the memo kept it.
  it('keeps no reading when no two of three agree, so the next read asks again', async () => {
    const answer = (day: string) => Response.json({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', times: [{ tefillah: 'shacharis', days: [day], time: '9:00', quote: 'Shacharis 9:00' }] }) } }] })
    const fetchImpl = vi.fn()
    for (const day of ['sun', 'mon', 'tue']) fetchImpl.mockResolvedValueOnce(answer(day))
    const memo = readingMemo(null)
    expect((await readRegular({ text: POST }, DAYS, 'SOI', { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, newId: id, memo })).times[0].days).toEqual(['sun'])
    expect(memo.used()).toEqual({})
  })

  it('counts readings alike by their times, not their wording', () => {
    const text = 'Friday Mincha 4:15 / 4:30'
    const read = (time: string, notes?: string, quote = 'Friday Mincha') => tidyRegularReading({ kind: 'schedule', times: [{ tefillah: 'mincha', days: ['fri'], time, notes, quote }] }, { text }, DAYS, id)
    expect(read('4:15 PM').times).toHaveLength(1)
    expect(readingSignature(read('4:15 PM', 'Winter; in the chapel', 'Mincha 4:15'))).toBe(readingSignature(read('4:15pm', 'winter, chapel', 'Friday Mincha 4:15')))
    expect(readingSignature(read('4:15 PM', 'Winter'))).not.toBe(readingSignature(read('4:15 PM')))
    expect(readingSignature(read('4:15 PM'))).not.toBe(readingSignature(read('4:30 PM')))
  })
})

// Nov 25, the shul watch's night: Lower Merion's homepage and Sons of
// Israel's calendar and Tefillot page, as the AI read them that night.
describe('what the watch read wrong on Nov 25', () => {
  it('Lower Merion: every time on a line of several is kept', () => {
    const text = "This Week's Davening Times\nThursday, October 8th\nShacharit: 7:00 AM/8:00 AM\nFriday, October 9th\nShacharit: 7:00 AM /8:00 AM/9:00 AM (Beit Midrash)"
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-08',
        to: '2026-10-09',
        times: [
          { tefillah: 'shacharis', date: '2026-10-08', time: '7:00 AM', quote: 'Shacharit: 7:00 AM' },
          { tefillah: 'shacharis', date: '2026-10-08', time: '8:00 AM', quote: 'Shacharit: 8:00 AM' },
          { tefillah: 'shacharis', date: '2026-10-09', time: '7:00 AM', quote: 'Shacharit: 7:00 AM' },
          { tefillah: 'shacharis', date: '2026-10-09', time: '8:00 AM', quote: 'Shacharit: 8:00 AM' },
          { tefillah: 'shacharis', date: '2026-10-09', time: '9:00 AM', quote: '9:00 AM (Beit Midrash)' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.date} ${t.time}`)).toEqual(['2026-10-08 7:00 AM', '2026-10-08 8:00 AM', '2026-10-09 7:00 AM', '2026-10-09 8:00 AM', '2026-10-09 9:00 AM'])
  })

  // Dec 18, Young Israel of Woodmere's homepage: the label on its own line,
  // the times on the next. One read in three the AI quoted each time with
  // its label, and every time after the first was dropped.
  it('Woodmere: a label on its own line and the times under it are one line', () => {
    const text = 'Daily Davening Times\nWeekday Shacharis:\n5:45, 6:00, 6:30 and 7:00am\nSunday Mincha:\n1:00pm, 2:00pm'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['mon'], time: '5:45 AM', quote: 'Weekday Shacharis: 5:45' },
          { tefillah: 'shacharis', days: ['mon'], time: '6:00 AM', quote: 'Weekday Shacharis: 6:00' },
          { tefillah: 'shacharis', days: ['mon'], time: '7:00 AM', quote: 'Weekday Shacharis: 7:00am' },
          { tefillah: 'mincha', days: ['sun'], time: '2:00 PM', quote: 'Sunday Mincha: 2:00pm' },
          // Not under its label: still dropped.
          { tefillah: 'mincha', days: ['sun'], time: '6:30 AM', quote: 'Sunday Mincha: 6:30' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => `${t.tefillah} ${t.time}`)).toEqual(['shacharis 5:45 AM', 'shacharis 6:00 AM', 'shacharis 7:00 AM', 'mincha 2:00 PM'])
  })

  it('…but a quote still has to be one line’s words, in order', () => {
    const text = 'Shacharit: 7:00 AM/8:00 AM\nMincha: 9:00 PM'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['mon'], time: '9:00 AM', quote: 'Shacharit: 9:00 AM' },
          { tefillah: 'shacharis', days: ['mon'], time: '8:00 AM', quote: '8:00 AM Shacharit' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times).toEqual([])
  })

  it('Sons of Israel: two minyanim at one time on a calendar stay two, by name', () => {
    const text = 'Calendar\n9:00am Sephardic Minyan\n9:00am Main Sanctuary Minyan\n4:00pm Teen Minyan\n4:00pm Mincha'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-10',
        to: '2026-10-10',
        times: [
          { tefillah: 'shacharis', date: '2026-10-10', time: '9:00am', quote: '9:00am Sephardic Minyan' },
          { tefillah: 'shacharis', date: '2026-10-10', time: '9:00am', quote: '9:00am Main Sanctuary Minyan' },
          { tefillah: 'mincha', date: '2026-10-10', time: '4:00pm', quote: '4:00pm Teen Minyan', notes: 'Join for Mincha, stay for special Seudah Shlishit just for teens.' },
          { tefillah: 'mincha', date: '2026-10-10', time: '4:00pm', quote: '4:00pm Mincha', notes: 'Mincha on Shabbat when there is Seudah Shlishit' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.notes])).toEqual([
      ['9:00am', 'Sephardic Minyan'],
      ['9:00am', 'Main Sanctuary Minyan'],
      ['4:00pm', 'Join for Mincha, stay for special Seudah Shlishit just for teens.'],
      ['4:00pm', 'Mincha on Shabbat when there is Seudah Shlishit'],
    ])
  })

  it('Sons of Israel: a calendar line naming only a minyan is a minyan of the prayer beside it', () => {
    const text = 'Calendar\n4:05pm Teen Minyan\nJoin for Mincha, stay for special Seudah Shlishit just for teens.\n4:05pm Mincha\n10:00am Youth Groups'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-10-10',
        to: '2026-10-10',
        times: [
          { tefillah: 'other', date: '2026-10-10', time: '4:05pm', quote: '4:05pm Teen Minyan', notes: 'Teen Minyan' },
          { tefillah: 'mincha', date: '2026-10-10', time: '4:05pm', quote: '4:05pm Mincha' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.time, t.notes ?? null])).toEqual([
      ['mincha', '4:05pm', 'Teen Minyan'],
      ['mincha', '4:05pm', null],
    ])
  })

  // Kesher Israel, Dec 20: its only Shabbos time is a "This week's events"
  // box, whose kiddush was last Shabbos's, and it was left out on 4 of 4
  // reads, leaving the listing's old end time standing.
  it('asks for a This week\'s Shabbat service beside usual weekday times as the usual Shabbos', () => {
    const [system] = regularMessages({ text: 'Daily minyan\nThis week\'s events\nShabbat service\n9:30AM - 11:30AM' }, DAYS, 'Kesher Israel') as { content: string }[]
    expect(system.content).toMatch(/not a program or an event, even listed under a heading of events/)
    expect(system.content).toMatch(/a Shabbos service in a box headed only "This week's"[^.]*it is days \["sat"\], even when the box mentions a Shabbos already over/)
  })

  it('Sons of Israel: a teen Mincha/Maariv at the main minyan\'s times stays its own Mincha and Maariv', () => {
    const text =
      'SHABBAT MINCHA/MAARIV\nShabbat afternoon mincha begins approximately 45 minutes before shkiya and is followed by Seudah Shlishit. Maariv takes place within 5 minutes of the time for Havdalah.\nSHABBAT TEEN MINCHA/MAARIV\nTeen Mincha/Maariv takes place each Shabbat concurrent to the main sanctuary’s schedule for Mincha and Maariv.'
    const teen = 'Teen Mincha/Maariv takes place each Shabbat concurrent to the main sanctuary’s schedule for Mincha and Maariv.'
    const notes = 'Teen minyan'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: ['sat'], time: 'approximately 45 minutes before shkiya', quote: 'Shabbat afternoon mincha begins approximately 45 minutes before shkiya' },
          { tefillah: 'maariv', days: ['sat'], time: 'within 5 minutes of the time for Havdalah', quote: 'Maariv takes place within 5 minutes of the time for Havdalah.' },
          { tefillah: 'mincha', days: ['sat'], time: 'approximately 45 minutes before shkiya', notes, quote: teen },
          { tefillah: 'maariv', days: ['sat'], time: 'within 5 minutes of the time for Havdalah', notes, quote: teen },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.notes ?? null])).toEqual([
      ['mincha', null],
      ['maariv', null],
      ['mincha', 'Teen minyan'],
      ['maariv', 'Teen minyan'],
    ])
  })

  it("B'nai Abraham: an evening minyan with no days and no time, only \"call to find out\", is a weekday one", () => {
    const text = 'Evening – Mincha & Maariv:\nPlease call (215) 238-2100 to find out if there will be an evening minyan.\nFriday night services – 10 minutes before sundown\nShacharis: by arrangement'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', time: 'Call to find out', quote: 'Please call (215) 238-2100 to find out if there will be an evening minyan.' },
          // Never for a time it can read: that one needs its days.
          { tefillah: 'mincha_maariv', time: '10 minutes before sundown', quote: 'Friday night services – 10 minutes before sundown' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.days, t.time])).toEqual([['mincha_maariv', ['sun', 'mon', 'tue', 'wed', 'thu'], 'Call to find out']])
  })

  it("B'nai Abraham: …even when the AI gives it Shabbos too; under a Shabbos heading it stays Shabbos's", () => {
    // Dec 20: one read in three gave it Sun-Thu and Sat, over Shabbos's own time.
    const text = 'Evening – Mincha & Maariv:\nPlease call (215) 238-2100 to find out if there will be an evening minyan.\nShabbat\nMincha: call for the time'
    const quote = 'Please call (215) 238-2100 to find out if there will be an evening minyan.'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'], time: 'Call to find out', quote },
          { tefillah: 'mincha', days: ['sat'], time: 'Call for the time', quote: 'Mincha: call for the time' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.days])).toEqual([
      ['mincha_maariv', ['sun', 'mon', 'tue', 'wed', 'thu']],
      ['mincha', ['sat']],
    ])
  })

  it('…while a usual time given twice (summary and detail) is still one', () => {
    const text = 'Weekdays: 8:15am\nOur 8:15 weekday Shacharit operates in partnership with Politz Day School.'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['mon', 'tue'], time: '8:15am', quote: 'Weekdays: 8:15am' },
          { tefillah: 'shacharis', days: ['mon', 'tue', 'wed'], time: '8:15am', quote: 'Our 8:15 weekday Shacharit' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([['mon', 'tue', 'wed']])
  })

  // Teaneck, Dec 18: "Weekday Mincha/Maariv 8:00 pm" came back Monday to
  // Friday, so a Friday at 8 pm, hours into Shabbos (the user: "don't see
  // this").
  it('tells the reader a weekday evening time isn’t Friday night’s unless the line names Friday', () => {
    const [system] = regularMessages({ text: 'Weekday Mincha/Maariv\n8:00 pm' }, DAYS, 'Young Israel of Teaneck') as { content: string }[]
    expect(system.content).toContain('A Mincha or Maariv under "Weekday", "Weekdays" or "Daily" with no days of its own is never Friday\'s, at any hour')
  })

  // The Dec 20 round, as the user judged it.
  const WEEK = { today: '2026-12-20', days: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map((date) => ({ date, names: [] })) }
  it('Woodmere: a daily Maariv isn’t Motzei Shabbos’s unless its line says so', () => {
    const text = 'Daily Maariv: 6:00pm, 6:30pm\nMaariv Sun–Thu & Motzei Shabbos 10:00pm'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'], time: '6:00pm', quote: 'Daily Maariv: 6:00pm' },
          { tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'], time: '10:00pm', quote: 'Maariv Sun–Thu & Motzei Shabbos 10:00pm' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([
      ['sun', 'mon', 'tue', 'wed', 'thu'],
      ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'],
    ])
  })

  it('Bais Medrash: a week’s late Maariv isn’t put on Friday night when its line gives it every weekday', () => {
    const text = 'Shacharis:\nMonday - Friday: 6:00 AM\nLate Ma’ariv:\nSimcha Hall: 9:15 PM\nFriday, December 25: Maariv: 4:40 PM'
    const late = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'].map((date) => ({ tefillah: 'maariv', date, time: '9:15 PM', quote: 'Simcha Hall: 9:15 PM' }))
    const r = tidyRegularReading(
      { kind: 'week', from: '2026-12-21', to: '2026-12-25', times: [...late, { tefillah: 'maariv', date: '2026-12-25', time: '4:40 PM', quote: 'Friday, December 25: Maariv: 4:40 PM' }] },
      { text },
      WEEK,
      id,
    )
    expect(r.times.map((t) => `${t.date} ${t.time}`)).toEqual(['2026-12-21 9:15 PM', '2026-12-22 9:15 PM', '2026-12-23 9:15 PM', '2026-12-24 9:15 PM', '2026-12-25 4:40 PM'])
  })

  it('Riverdale: one Maariv said by its day’s line and the week’s is one, with no note made of what’s left', () => {
    const text = 'Sunday - 10Th TEVES SCHEDULE\nMa’ariv - 5:00 & 9:00 p.m.\nLate Maariv II:\nSunday – Thursday 9:00 p.m.'
    const r = tidyRegularReading(
      {
        kind: 'week',
        from: '2026-12-20',
        to: '2026-12-21',
        times: [
          { tefillah: 'maariv', date: '2026-12-20', time: '9:00 PM', quote: 'Ma’ariv - 5:00 & 9:00 p.m.' },
          { tefillah: 'maariv', date: '2026-12-20', time: '9:00 PM', quote: 'Sunday – Thursday 9:00 p.m.' },
          { tefillah: 'maariv', date: '2026-12-21', time: '9:00 PM', quote: 'Sunday – Thursday 9:00 p.m.' },
        ],
      },
      { text },
      WEEK,
      id,
    )
    expect(r.times.map((t) => [t.date, t.time, t.notes ?? null])).toEqual([
      ['2026-12-20', '9:00 PM', null],
      ['2026-12-21', '9:00 PM', null],
    ])
  })

  it('…and drops Friday from a Maariv over several days when its line never names Friday', () => {
    const text = 'Weekday Mincha/Maariv\n8:00 pm\nMincha/Maariv Sun–Fri 4:20 PM\nMaariv M-F 9:15 pm\nMincha 4:00 pm'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '8:00 pm', quote: '8:00 pm' },
          { tefillah: 'mincha_maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], time: '4:20 PM', quote: 'Mincha/Maariv Sun–Fri 4:20 PM' },
          { tefillah: 'maariv', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '9:15 pm', quote: 'Maariv M-F 9:15 pm' },
          { tefillah: 'mincha', days: ['mon', 'fri'], time: '4:00 pm', quote: 'Mincha 4:00 pm' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([
      ['mon', 'tue', 'wed', 'thu'],
      ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'],
      ['mon', 'tue', 'wed', 'thu', 'fri'],
      ['mon', 'fri'],
    ])
  })

  // Woodmere, Dec 19: "Daily Weekday Mincha: 1:00pm and 3:00pm" came back
  // Sunday to Friday. A Friday Mincha is never assumed from the weekdays'.
  it('drops Friday from a weekday Mincha at any hour when its line never names Friday', () => {
    const text = 'Sunday Mincha:\n1:00pm, 2:00pm, 3:00pm\nDaily Weekday Mincha: 1:00pm and 3:00pm\nMincha Sun–Fri 1:30 PM\nMincha Mon & Fri 12:30 PM'
    const sunFri = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri']
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: sunFri, time: '1:00pm', quote: 'Daily Weekday Mincha: 1:00pm and 3:00pm' },
          { tefillah: 'mincha', days: sunFri, time: '1:30 PM', quote: 'Mincha Sun–Fri 1:30 PM' },
          { tefillah: 'mincha', days: ['mon', 'fri'], time: '12:30 PM', quote: 'Mincha Mon & Fri 12:30 PM' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([['sun', 'mon', 'tue', 'wed', 'thu'], sunFri, ['mon', 'fri']])
  })

  it('Sons of Israel: a weekday evening time isn’t Friday’s when Friday night has its own', () => {
    const text = 'Weekdays: Approximately 15 minutes before shkiah.\nFriday: In the summer, Mincha followed by Kabbalat Shabbat takes place at 7:00pm.'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha_maariv', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: 'Approximately 15 minutes before shkiah', quote: 'Approximately 15 minutes before shkiah.' },
          { tefillah: 'mincha', days: ['fri'], time: '7:00pm', season: 'summer', quote: 'Mincha followed by Kabbalat Shabbat takes place at 7:00pm.' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.tefillah, t.days])).toEqual([
      ['mincha_maariv', ['mon', 'tue', 'wed', 'thu']],
      ['mincha_kabbalas_shabbos', ['fri']],
    ])
  })

  it('…and stays Friday’s when Friday night isn’t given apart, or it’s an early Mincha', () => {
    const text = 'Weekdays: Mincha 1:30pm\nMincha/Maariv Mon & Fri 15 min before sunset\nFriday: Kabbalat Shabbat 7:00pm'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: ['mon', 'fri'], time: '1:30pm', quote: 'Weekdays: Mincha 1:30pm' },
          { tefillah: 'mincha_maariv', days: ['mon', 'fri'], time: '15 min before sunset', quote: 'Mincha/Maariv Mon & Fri 15 min before sunset' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.days)).toEqual([
      ['mon', 'fri'],
      ['mon', 'fri'],
    ])
  })
})

// Oct 27, Sons of Israel's Shabbos Mincha: "…Weekly at the same time as
// Shabbat Mincha at SOI. For", a note cut at 120 characters mid-sentence.
describe('clipNote', () => {
  const soi = 'Join for Mincha, stay for special Seudah Shlishit just for teens. Weekly at the same time as Shabbat Mincha at SOI. For teens in grades 8 to 12.'
  it('ends at the last whole sentence that fits', () => {
    expect(clipNote(soi, 120)).toBe('Join for Mincha, stay for special Seudah Shlishit just for teens. Weekly at the same time as Shabbat Mincha at SOI.')
  })
  it('with no sentence end to stop at, a whole word and …', () => {
    expect(clipNote('Following the early minyan in the small beis medrash downstairs', 30)).toBe('Following the early minyan in…')
  })
  it('one that fits as it is', () => {
    expect(clipNote('  following Kiddush ', 120)).toBe('following Kiddush')
  })
})

describe('what the shul watch asks besides the times (DESCRIBE)', () => {
  const email = 'This Week at Kol Tzedek\nFriday: No Shabbat Services!\nShabbat morning 10:00 AM, hybrid'
  const raw = {
    kind: 'week',
    complete: true,
    from: '2026-10-09',
    to: '2026-10-10',
    shape: 'schedule',
    heading: 'This Week at Kol Tzedek',
    cancelled: [
      { date: '2026-10-09', tefillah: null, quote: 'No Shabbat Services!' },
      { date: '2026-10-10', tefillah: 'mincha', quote: 'Mincha is cancelled' },
    ],
    times: [{ tefillah: 'shacharis', date: '2026-10-10', time: '10:00 AM', quote: 'Shabbat morning 10:00 AM' }],
  }

  it('keeps the shape, the heading, and only cancellations in the message’s own words', () => {
    const r = tidyRegularReading(raw, { text: email }, DAYS, id)
    expect(r).toMatchObject({ shape: 'schedule', heading: 'This Week at Kol Tzedek', cancelled: [{ date: '2026-10-09', quote: 'No Shabbat Services!' }] })
    expect(r.cancelled).toHaveLength(1)
  })

  it('says nothing of them when it wasn’t asked, and isn’t asked unless the watch asks', () => {
    const plainRaw: Record<string, unknown> = { ...raw }
    for (const k of ['shape', 'heading', 'cancelled']) delete plainRaw[k]
    expect(tidyRegularReading(plainRaw, { text: email }, DAYS, id)).not.toHaveProperty('shape')
    const system = (describe: boolean) => (regularMessages({ text: email }, DAYS, 'Kol Tzedek', { describe }) as { content: string }[])[0].content
    expect(system(false)).not.toContain('"shape"')
    expect(system(true)).toContain('"shape"')
  })
})

// Dec 19: "should say 8:45 is sephardic" (New Rochelle's calendar) and
// "we should say 8:30 is sephardic minyan" (Forest Hills' Shabbos page).
describe('a minyan known by its nusach, who it is for or its room', () => {
  it('tells the reader to say so, two at one time or not', () => {
    const [system] = regularMessages({ text: '8:45am Sephardic' }, DAYS, 'Young Israel of New Rochelle') as { content: string }[]
    expect(system.content).toMatch(/held at the same time as another .*concurrent to the main sanctuary's schedule.*an entry for each of those times/)
    expect(system.content).toContain('A minyan the message names by its nusach, who it\'s for, how it\'s held or its own room ("Sephardic Minyan", "8:45am Sephardic"')
  })

  it('says it when the reader left the note out, from a line of one time', () => {
    const text =
      'Saturday, October 10, 2026:\n7:30am Hashkama\n8:45am Sephardic\n9:00am Main Shul\n' +
      'We have a Sephardic Minyan, the Tiffereth Shalom Minyan, which takes place in the Ballroom at 8:30AM.\n' +
      'We have a Young Professionals Minyan in the Gluck Beis Medrash at 9:30AM.\n' +
      '9:10am Young Prof. Minyan\n' +
      'Teen Minyan 10:00am\n' +
      'Shacharis 6:30 Sephardi, 7:00 Main'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', date: '2026-10-10', time: '8:45am', quote: '8:45am Sephardic' },
          { tefillah: 'shacharis', date: '2026-10-10', time: '9:00am', quote: '9:00am Main Shul' },
          { tefillah: 'shacharis', days: ['sat'], time: '8:30AM', quote: 'which takes place in the Ballroom at 8:30AM' },
          { tefillah: 'shacharis', days: ['sat'], time: '9:30AM', quote: 'We have a Young Professionals Minyan in the Gluck Beis Medrash at 9:30AM' },
          { tefillah: 'shacharis', days: ['sun'], time: '9:10am', quote: '9:10am Young Prof. Minyan' },
          { tefillah: 'shacharis', days: ['sun'], time: '10:00am', quote: 'Teen Minyan 10:00am', notes: 'Teen Minyan' },
          { tefillah: 'shacharis', days: ['mon'], time: '6:30', quote: 'Shacharis 6:30 Sephardi, 7:00 Main' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.time, t.notes ?? null])).toEqual([
      ['8:45am', 'Sephardic'],
      ['9:00am', null],
      ['8:30AM', 'Sephardic'],
      ['9:30AM', 'Young Professionals, Beis Medrash'],
      ['9:10am', 'Young Professionals'],
      ['10:00am', 'Teen Minyan'],
      // Two times on its line: which one is Sephardi isn't the line's to say.
      ['6:30am', null],
    ])
  })
})

// Dec 19, Young Israel of Teaneck: "I wouldn't say they are separate
// minyanim" of its summary's (MS)/(BM) times and its list below.
describe('a usual time given with its room and again without', () => {
  it('is one minyan, with its room; a day only the plain one gives stays', () => {
    const text = 'Shacharis- SUN 7:00/8:00 AM (MS)\nShacharis- M/TH 7:05 AM (BM)\nWeekday Shacharit\nSunday 7:00, 8:00\nMonday 7:05\nThursday 7:05\nFriday 7:05'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'shacharis', days: ['sun'], time: '7:00 AM', notes: '(MS)', quote: 'SUN 7:00/8:00 AM (MS)' },
          { tefillah: 'shacharis', days: ['sun'], time: '8:00 AM', notes: '(MS)', quote: 'SUN 7:00/8:00 AM (MS)' },
          { tefillah: 'shacharis', days: ['mon', 'thu'], time: '7:05 AM', notes: '(BM)', quote: 'M/TH 7:05 AM (BM)' },
          { tefillah: 'shacharis', days: ['sun'], time: '7:00', quote: 'Sunday 7:00, 8:00' },
          { tefillah: 'shacharis', days: ['sun'], time: '8:00', quote: 'Sunday 7:00, 8:00' },
          { tefillah: 'shacharis', days: ['mon', 'thu', 'fri'], time: '7:05', quote: 'Friday 7:05' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [t.days.join(' '), t.time, t.notes ?? null])).toEqual([
      ['sun', '7:00 AM', '(MS)'],
      ['sun', '8:00 AM', '(MS)'],
      ['mon thu', '7:05 AM', '(BM)'],
      ['fri', '7:05am', null],
    ])
  })
})

// Dec 19: Hollywood Beach's Shabbos Mincha came out "at SHABBAT MINCHAH"
// and San Diego's Friday Mincha "at Mincha" ("don't need at SHABBAT
// MINCHAH as a comment").
describe('a time counted from a zman', () => {
  it('names no one it is for from its line', () => {
    const text = 'SHABBAT MINCHAH: 20 min. before sunset.\nMincha – 20 min. before sunset'
    const r = tidyRegularReading(
      {
        kind: 'schedule',
        times: [
          { tefillah: 'mincha', days: ['sat'], time: '20 min. before sunset', quote: 'SHABBAT MINCHAH: 20 min. before sunset' },
          { tefillah: 'mincha', days: ['fri'], time: '20 min. before sunset', quote: 'Mincha – 20 min. before sunset' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => [[...t.days].sort().join(' '), t.anchor ?? null, t.where ?? null])).toEqual([['fri sat', 'sunset', null]])
  })
})

// Dec 19, Young Israel of West Hempstead's calendar: "I think 8:15
// shacharit club should be on there for sundays".
describe('a davening named as a club', () => {
  it('tells the reader it is a minyan, not a program', () => {
    const [system] = regularMessages({ text: '8:15am Sunday Morning Shacharit Club' }, DAYS, 'Young Israel of West Hempstead') as { content: string }[]
    expect(system.content).toContain('A davening the shul names as a club or a group\'s ("8:15am Sunday Morning Shacharit Club"')
  })
})

describe('two minyanim at one time on a calendar date', () => {
  it('names the club and leaves the plain Shacharit unnamed', () => {
    const text = 'Sunday, October 11, 2026:\n8:15am Shacharit\n8:15am Sunday Morning Shacharit Club'
    const r = tidyRegularReading(
      {
        kind: 'week',
        times: [
          { tefillah: 'shacharis', date: '2026-10-11', time: '8:15am', quote: '8:15am Shacharit' },
          { tefillah: 'shacharis', date: '2026-10-11', time: '8:15am', quote: '8:15am Sunday Morning Shacharit Club' },
        ],
      },
      { text },
      DAYS,
      id,
    )
    expect(r.times.map((t) => t.notes ?? null)).toEqual([null, 'Sunday Morning Shacharit Club'])
  })
})

describe('a Sephardic shul’s names for its prayers', () => {
  // Shearith Israel's "Thurs (Dec 24) Early Minha/Arbit: 4:25 pm" came
  // back as Maariv: the line's own words were matched for "Minch" only
  // (fresh trial, Dec 20).
  it('reads Minha/Arbit as Mincha and Maariv', () => {
    expect(namedByLine('maariv', 'Thurs (Dec 24) Early Minha/Arbit: 4:25 pm')).toBe('mincha_maariv')
    expect(namedByLine('maariv', 'Minha 4:05 pm')).toBe('mincha')
  })
  it('never takes a minhag for Mincha', () => {
    expect(namedByLine('maariv', 'Arbit, as is our minhag, 6:30 pm')).toBe('maariv')
  })
})

describe('what the fresh trial read wrong on Dec 20', () => {
  const [system] = regularMessages({ text: 'Shacharit 7:15' }, DAYS, 'a shul') as { content: string }[]
  // Park Avenue lists the holidays its minyanim are held on by name. The
  // site's "holiday" is its own fixed set (secularHolidays.ts: Veterans
  // Day in, Christmas Eve out), so such a list isn't read as it: the dates
  // that fall in the read come back as dates.
  it('never takes a shul’s own list of holidays as the site’s holiday day', () => {
    expect(system.content).not.toMatch(/following holidays/)
  })
  // Central Synagogue: "Saturdays, 9:30 am … Please check our calendar
  // for an exact schedule each week". Its calendar had an 11:30 on Jan 23,
  // and the site showed the usual 9:30 beside it. The user: "drop it".
  it('leaves out a usual time the shul says to check its calendar for each week', () => {
    expect(system.content).toMatch(/check our calendar for an exact schedule each week.*leave out/)
  })
  // ASBI's newcomers' guide: "9:00 - 9:25 Preliminary blessings and Psalms.
  // 9:25 - 9:45 Shacharit …" came back as two Shacharis minyanim. The
  // user: "this is one minyan … it's just explaining the parts of davening".
  it('reads a service’s order of parts as no minyan of its own', () => {
    expect(system.content).toMatch(/parts of one service.*not a minyan/i)
  })
})

describe('the evening before a holiday (holiday trial, Dec 21)', () => {
  // BZBI's High Holy Days page gave Kol Nidre on Sun Sep 20 and Erev Rosh
  // Hashanah on Fri Sep 11; the reader was told only the festival's own
  // days, so both were dropped.
  const yomKippur: Festival = {
    festival: 'Yom Kippur',
    name: 'Yom Kippur 5787',
    from: '2026-09-21',
    to: '2026-09-21',
    days: [{ date: '2026-09-21', yomTov: true, cholHamoed: false, name: 'Yom Kippur', festival: 'Yom Kippur' }],
  }
  const page = 'Kol Nidre: Sunday, September 20 6:30 PM Kol Nidre in Goldberg Sanctuary\nMonday 9:00 AM Service in Goldberg Sanctuary'

  it('is one of the days the reader is told, as Erev', () => {
    const [system] = scheduleMessages({ text: page }, yomKippur, 'BZBI') as { content: string }[]
    expect(system.content).toContain('2026-09-20 (Sun Sep 20): Erev Yom Kippur')
  })

  it('keeps a time on it, and the schedule starts that day', () => {
    const r = tidyScheduleReading(
      {
        times: [
          { tefillah: 'maariv', on: ['2026-09-20'], time: '6:30pm', notes: 'Kol Nidre', quote: '6:30 PM Kol Nidre in Goldberg Sanctuary' },
          { tefillah: 'shacharis', on: ['2026-09-21'], time: '9:00am', quote: '9:00 AM Service in Goldberg Sanctuary' },
        ],
      },
      yomKippur,
      { text: page },
      id,
    )
    expect(r.schedule.minyanim.map((m) => [m.tefillah, m.on, m.time])).toEqual([
      ['maariv', ['2026-09-20'], '6:30pm'],
      ['shacharis', ['2026-09-21'], '9:00am'],
    ])
    expect(r.schedule).toMatchObject({ from: '2026-09-20', to: '2026-09-21' })
  })

  it('a schedule with nothing on it starts on the festival, as before', () => {
    const r = tidyScheduleReading({ times: [{ tefillah: 'shacharis', on: ['2026-09-21'], time: '9:00am', quote: '9:00 AM Service in Goldberg Sanctuary' }] }, yomKippur, { text: page }, id)
    expect(r.schedule.from).toBe('2026-09-21')
  })

  it('but not two days before', () => {
    const r = tidyScheduleReading({ times: [{ tefillah: 'maariv', on: ['2026-09-19'], time: '6:30pm', quote: '6:30 PM Kol Nidre in Goldberg Sanctuary' }] }, yomKippur, { text: page }, id)
    expect(r.times).toEqual([])
  })
})

describe('candle lighting and Havdalah are not prayers (holiday trial, Dec 21)', () => {
  // The Shtiebel's Sukkot page, as the trial read it: both came through as
  // "other" prayer times.
  const page = 'After 7:31pm: Candle lighting\n9:00am: Shacharit Followed by Full Kiddush Lunch\n7:29pm: Havdalah\n6:35 PM Candle Lighting/Mincha/Kabbolos Shabbos\nYom Tov ends 7:30pm'

  it('the reader is told to leave them out', () => {
    const [system] = scheduleMessages({ text: page }, sukkos, 'The Shtiebel') as { content: string }[]
    expect(system.content).toMatch(/Candle lighting, Havdalah[^.]*are not prayers: leave them out/)
  })

  it('a time that is only candle lighting or Havdalah is dropped; a prayer held at candle lighting stays', () => {
    const r = tidyScheduleReading(
      {
        times: [
          { tefillah: 'other', on: ['2026-09-26'], time: 'After 7:31pm', quote: 'After 7:31pm: Candle lighting' },
          { tefillah: 'other', on: ['2026-09-27'], time: '7:29pm', notes: 'Havdalah', quote: '7:29pm: Havdalah' },
          { tefillah: 'other', on: ['2026-09-27'], time: '7:30pm', quote: 'Yom Tov ends 7:30pm' },
          { tefillah: 'shacharis', on: ['2026-09-26'], time: '9:00am', quote: '9:00am: Shacharit Followed by Full Kiddush Lunch' },
          { tefillah: 'mincha_kabbalas_shabbos', on: ['2026-10-02'], time: '6:35pm', quote: '6:35 PM Candle Lighting/Mincha/Kabbolos Shabbos' },
        ],
      },
      sukkos,
      { text: page },
      id,
    )
    expect(r.times.map((t) => t.tefillah)).toEqual(['shacharis', 'mincha_kabbalas_shabbos'])
  })
})

// Dec 22, the exam: read four times each, 5 of Philly's 28 pages gave a
// line in some readings and not others, and with no two readings alike
// the first was used and asked again every night.
describe('readings that each differ by a line', () => {
  const text = 'Shacharit Sunday 8:30 AM\nShacharit Monday - Friday 7:15 AM\nMajor secular holidays: 8:30 AM\nFriday Mincha 7:00 PM in the summer\nWeekdays: Mincha/Maariv 4:30'
  const tidied = (raw: unknown) => tidyRegularReading(raw, { text }, DAYS, () => '')
  const sun = { tefillah: 'shacharis', days: ['sun'], time: '8:30am', quote: 'Shacharit Sunday 8:30 AM' }
  const week = { tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7:15am', quote: 'Shacharit Monday - Friday 7:15 AM' }
  const weekWinter = { ...week, notes: 'Winter only' }
  const holiday = { tefillah: 'shacharis', days: ['holiday'], time: '8:30am', quote: 'Major secular holidays: 8:30 AM' }
  const friday = { tefillah: 'mincha', days: ['fri'], time: '7:00pm', notes: 'Summer only', quote: 'Friday Mincha 7:00 PM in the summer' }
  const reading = (...times: unknown[]) => ({ kind: 'schedule', complete: true, season: null, times })
  const lines = (raw: unknown) => tidied(raw).times.map((t) => `${t.tefillah} ${t.days.join(',')} ${t.time}${t.notes ? ` (${t.notes})` : ''}`)

  it('keeps each time two of three readings give, and drops what only one does', () => {
    const a = reading(sun, week, holiday)
    const b = reading(sun, weekWinter, friday)
    const c = reading(sun, week, friday)
    // The weekday Shacharis without "Winter" (two readings), the holiday
    // time only one gave left out, Friday's Mincha two gave kept.
    expect(lines(readingOfMost([a, b, c], tidied))).toEqual(['shacharis sun 8:30am', 'shacharis mon,tue,wed,thu,fri 7:15am', 'mincha fri 7:00pm (Summer only)'])
  })

  it('doesn’t settle a minyan each reading gives its own way by leaving it out', () => {
    const day = (d: string) => ({ tefillah: 'mincha_maariv', days: [d], time: '4:30pm', quote: 'Mincha/Maariv 4:30' })
    expect(readingOfMost([reading(sun, day('sun')), reading(sun, day('mon')), reading(sun, day('tue'))], tidied)).toBeNull()
    // One reading's own version beside the one two agree on is just dropped.
    expect(lines(readingOfMost([reading(sun, week), reading(sun, weekWinter), reading(sun, week)], tidied))).toEqual(['shacharis sun 8:30am', 'shacharis mon,tue,wed,thu,fri 7:15am'])
  })

  it('can’t be made from fewer than three readings', () => {
    expect(readingOfMost([reading(sun), null, reading(sun)], tidied)).toBeNull()
  })

  it('agreedReading: two alike stand; a third decides; with no two alike, what most give is used and kept', async () => {
    const sig = (r: unknown) => readingSignature(tidied(r))
    const asked = (...answers: unknown[]) => {
      const left = [...answers]
      return async () => left.shift() ?? null
    }
    const a = reading(sun, week, holiday), b = reading(sun, weekWinter, friday), c = reading(sun, week, friday)
    expect(await agreedReading(asked(a, a), sig)).toEqual({ raw: a, agreed: true })
    expect(await agreedReading(asked(a, b, b), sig)).toEqual({ raw: b, agreed: true })
    const merged = await agreedReading(asked(a, b, c), sig, (raws) => readingOfMost(raws, tidied))
    expect(merged.agreed).toBe(true)
    expect(lines(merged.raw)).toEqual(['shacharis sun 8:30am', 'shacharis mon,tue,wed,thu,fri 7:15am', 'mincha fri 7:00pm (Summer only)'])
    // Without it, as before: the first, not kept.
    expect(await agreedReading(asked(a, b, c), sig)).toEqual({ raw: a, agreed: false })
  })
})


// Rules written from the faults of the second set-aside batch (Dec 23),
// on made-up pages: those pages themselves are never fixed against.
describe('what the second set-aside batch read wrong (Dec 23)', () => {
  const week = (from: string, n = 14) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10), names: [] }))
  const lines = (r: { times: { tefillah: string; date?: string; days: readonly string[]; time: string }[] }) => r.times.map((t) => `${t.tefillah} ${t.date ?? t.days.join(',')} ${t.time.replace(/\s+/g, '').toLowerCase()}`)

  it('names Friday’s Mincha from its own line, not a longer one that holds it', () => {
    const text = 'Monday, January 4\n4:30pm Mincha/Maariv\nTuesday, January 5\n4:30pm Mincha/Maariv\nFriday, January 8\n4:30pm Mincha\n4:25pm Candle Lighting'
    const times = [
      { tefillah: 'mincha_maariv', date: '2027-01-04', time: '4:30pm', quote: '4:30pm Mincha/Maariv' },
      { tefillah: 'mincha_maariv', date: '2027-01-08', time: '4:30pm', quote: '4:30pm Mincha' },
    ]
    const r = tidyRegularReading({ kind: 'week', times }, { text }, { today: '2027-01-03', days: week('2027-01-03') }, id)
    expect(lines(r)).toEqual(['mincha_maariv 2027-01-04 4:30pm', 'mincha 2027-01-08 4:30pm'])
  })

  it('files Kabbalas Shabbos on the Friday, whatever day it came back on', () => {
    const text = 'Shabbos\nMincha and Kabbalas Shabbos at Shul 4:20pm\nShacharis 9:00am'
    const times = [
      { tefillah: 'mincha_kabbalas_shabbos', date: '2027-01-09', time: '4:20pm', quote: 'Mincha and Kabbalas Shabbos at Shul 4:20pm' },
      { tefillah: 'shacharis', date: '2027-01-09', time: '9:00am', quote: 'Shacharis 9:00am' },
    ]
    const days = week('2027-01-03')
    expect(lines(tidyRegularReading({ kind: 'week', times }, { text }, { today: '2027-01-04', days }, id))).toEqual(['mincha_kabbalas_shabbos 2027-01-08 4:20pm', 'shacharis 2027-01-09 9:00am'])
    // Read on that Saturday, its Friday is over.
    expect(lines(tidyRegularReading({ kind: 'week', times }, { text }, { today: '2027-01-09', days }, id))).toEqual(['shacharis 2027-01-09 9:00am'])
    // As a usual time, Saturday is Friday.
    const usual = tidyRegularReading({ kind: 'schedule', times: [{ tefillah: 'kabbalas_shabbos', days: ['sat'], time: '6:00pm', quote: 'Kabbalas Shabbos at Shul 4:20pm'.replace('4:20', '6:00') }] }, { text: 'Kabbalas Shabbos at Shul 6:00pm' }, { today: '2027-01-04', days }, id)
    expect(lines(usual)).toEqual(['kabbalas_shabbos fri 6:00pm'])
  })

  it('drops a time in words on a date that has that minyan at a time', () => {
    const text = 'Kabbalat Shabbat : 4:30pm\nMincha, Kabbalas Shabbos, and Maariv - Time follows the week’s candle lighting'
    const times = [
      { tefillah: 'kabbalas_shabbos', date: '2027-01-08', time: '4:30pm', quote: 'Kabbalat Shabbat : 4:30pm' },
      { tefillah: 'mincha_kabbalas_shabbos', date: '2027-01-09', time: 'Time follows the week’s candle lighting', quote: 'Mincha, Kabbalas Shabbos, and Maariv - Time follows the week’s candle lighting' },
    ]
    const r = tidyRegularReading({ kind: 'week', times }, { text }, { today: '2027-01-04', days: week('2027-01-03') }, id)
    expect(lines(r)).toEqual(['kabbalas_shabbos 2027-01-08 4:30pm'])
  })

  const holidayPage = (above = '') =>
    `Morning Minyan\nMondays to Fridays\n6:45AM\nSundays\n8:00AM\n${above}Thanksgiving week:\nThursday, November 26\nMinyan at 8:00AM\nFriday, November 27\nMinyan at 8:15AM`
  const holidayTimes = [
    { tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '6:45AM', quote: '6:45AM' },
    { tefillah: 'shacharis', date: '2026-11-24', time: '6:45AM', quote: '6:45AM' },
    { tefillah: 'shacharis', date: '2026-11-26', time: '8:00AM', quote: 'Minyan at 8:00AM' },
    { tefillah: 'shacharis', date: '2026-11-27', time: '8:15AM', quote: 'Minyan at 8:15AM' },
  ]
  const read = (text: string) => lines(tidyRegularReading({ kind: 'schedule', times: holidayTimes }, { text }, { today: '2026-11-23', days: week('2026-11-22') }, id))

  it('leaves out a usual time written again on a date the page doesn’t give', () => {
    expect(read(holidayPage())).toEqual(['shacharis mon,tue,wed,thu,fri 6:45am', 'shacharis 2026-11-26 8:00am', 'shacharis 2026-11-27 8:15am'])
  })

  it('keeps it where the page says its dates cover more days, or dates the line in words', () => {
    expect(read(holidayPage('Week of November 22\n'))).toContain('shacharis 2026-11-24 6:45am')
    expect(read(holidayPage().replace('Mondays to Fridays', 'Tomorrow'))).toContain('shacharis 2026-11-24 6:45am')
  })

  // A month's grid writes most dates as a bare number: its times are its own.
  it('never touches a calendar’s own dated times', () => {
    const text = 'Sunday, January 3, 2027:\n8:00am Shacharis\n4\n6:30am Shacharis\n5\n6:40am Shacharis\nThursday, January 7, 2027:\n6:30am Shacharis'
    const times = [['2027-01-03', '8:00am'], ['2027-01-04', '6:30am'], ['2027-01-05', '6:40am'], ['2027-01-07', '6:30am']].map(([date, time]) => ({ tefillah: 'shacharis', date, time, quote: `${time} Shacharis` }))
    expect(tidyRegularReading({ kind: 'week', times }, { text }, { today: '2027-01-03', days: week('2027-01-03') }, id).times).toHaveLength(4)
  })

  it('reads the dates a page writes with their month', () => {
    expect([...datesWritten('Thursday, December 24\nFri Jan. 1st\n12/28 Mincha', '2026-12-23')].sort()).toEqual(['2026-12-24', '2026-12-28', '2027-01-01'])
  })
})

// Rules written from the faults of the third set-aside batch (Dec 23), on
// made-up pages.
describe('what the third set-aside batch read wrong (Dec 23)', () => {
  const week = (from: string) => Array.from({ length: 14 }, (_, i) => ({ date: new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10), names: [] }))
  const read = (text: string, times: Record<string, unknown>[], kind = 'week') => tidyRegularReading({ kind, times }, { text }, { today: '2027-01-03', days: week('2027-01-03') }, id).times.map((t) => `${t.tefillah} ${t.date ?? t.days.join(',')}`)

  it('names Minḥah/Ma’ariv, however its ches is marked', () => {
    const text = '7:30am Shaḥarit\n6:00pm Minẖah/Ma\'ariv\n4:30pm Minḥah'
    expect(read(text, [
      { tefillah: 'maariv', date: '2027-01-04', time: '6:00pm', quote: '6:00pm Minẖah/Ma\'ariv' },
      { tefillah: 'maariv', date: '2027-01-05', time: '4:30pm', quote: '4:30pm Minḥah' },
    ])).toEqual(['mincha_maariv 2027-01-04', 'mincha 2027-01-05'])
    expect(namedByLine('maariv', '6:00pm Minẖah/Ma\'ariv')).toBe('mincha_maariv')
  })

  it('leaves out a service for tots, dated or usual, and keeps a youth minyan', () => {
    const text = '9:00am Shacharit\n10:30am Tot Shabbat\n9:15am Youth Minyan\nTorah for Tots Saturdays, 10:30 a.m.'
    expect(read(text, [
      { tefillah: 'shacharis', date: '2027-01-09', time: '9:00am', quote: '9:00am Shacharit' },
      { tefillah: 'shacharis', date: '2027-01-09', time: '10:30am', quote: '10:30am Tot Shabbat' },
      { tefillah: 'shacharis', date: '2027-01-09', time: '9:15am', quote: '9:15am Youth Minyan' },
    ])).toEqual(['shacharis 2027-01-09', 'shacharis 2027-01-09'])
    expect(read(text, [{ tefillah: 'shacharis', days: ['sat'], time: '10:30 a.m.', quote: 'Torah for Tots Saturdays, 10:30 a.m.' }], 'schedule')).toEqual([])
  })

  it('names a Friday evening’s Shabbat Service Kabbalas Shabbos', () => {
    const text = '6:15pm Shabbat Service\n10:30am Morning Service'
    expect(read(text, [{ tefillah: 'other', date: '2027-01-08', time: '6:15pm', quote: '6:15pm Shabbat Service' }])).toEqual(['kabbalas_shabbos 2027-01-08'])
  })
})

// The user's spot check of the third set-aside batch (Dec 23).
describe('what the user said of the third batch’s notes (Dec 23)', () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2027-01-0${i + 3}`, names: [] }))
  it('says a family service is one, from the heading above its line', () => {
    const text = 'Family Service\nSaturdays, 10:30 a.m. - Lower Chapel\nA place where students lead the prayers. It meets weekly during the school year.\nShabbat Morning\nSaturdays, 9:30 a.m. - Sanctuary'
    const r = tidyRegularReading({ kind: 'schedule', times: [
      { tefillah: 'shacharis', days: ['sat'], time: '10:30 a.m.', notes: 'Lower Chapel; meets weekly during the school year', quote: 'Saturdays, 10:30 a.m. - Lower Chapel' },
      { tefillah: 'shacharis', days: ['sat'], time: '9:30 a.m.', notes: 'Sanctuary', quote: 'Saturdays, 9:30 a.m. - Sanctuary' },
    ] }, { text }, { today: '2027-01-03', days }, id)
    expect(r.times.map((t) => t.notes)).toEqual(['Family Service; Lower Chapel; meets weekly during the school year', 'Sanctuary'])
  })

  it('drops a note’s pointer at the page’s own layout', () => {
    expect(withoutPagePointers('see above monthly schedule')).toBe('')
    expect(withoutPagePointers('Main sanctuary (see below for holidays)')).toBe('Main sanctuary')
    expect(withoutPagePointers('Sephardic; see above')).toBe('Sephardic')
    expect(withoutPagePointers('See Bulletin')).toBe('See Bulletin')
    const r = tidyRegularReading({ kind: 'schedule', times: [{ tefillah: 'mincha', days: ['sun'], time: '18 minutes before sunset', notes: 'see above monthly schedule', quote: 'Mincha: 18 minutes before sunset' }] }, { text: 'Sunday\nMincha: 18 minutes before sunset(see above monthly schedule)' }, { today: '2027-01-03', days }, id)
    expect(r.times[0].notes).toBeUndefined()
  })
})


// The fuller names are for a line that says Maariv (the user, Dec 23:
// "a line that names both is named for both"). Given them to choose
// from, the AI gave them to lines that name neither, one run in two (the
// exam, Dec 23). Made-up pages.
describe('a name with Maariv in it, only where the page says Maariv', () => {
  it('goes back to Kabbalas Shabbos on a line that names no Maariv', async () => {
    const { maarivOnlyWhereSaid } = await import('./scheduleReader')
    const page = 'Friday Night Services\nFriday night services are held in the chapel following candle lighting.\nShabbat service\nFriday, Dec 25th 7:00p to 8:00p'
    expect(maarivOnlyWhereSaid('kabbalas_shabbos_maariv', page, 'Friday night services are held in the chapel following candle lighting.')).toBe('kabbalas_shabbos')
    expect(maarivOnlyWhereSaid('kabbalas_shabbos_maariv', page, 'Friday, Dec 25th 7:00p to 8:00p')).toBe('kabbalas_shabbos')
    expect(maarivOnlyWhereSaid('mincha_kabbalas_shabbos_maariv', 'Friday\nMincha & Kabbalat Shabbat 4:10pm', 'Mincha & Kabbalat Shabbat 4:10pm')).toBe('mincha_kabbalas_shabbos')
  })
  it('stays where its line, or the heading just above, says Maariv', async () => {
    const { maarivOnlyWhereSaid } = await import('./scheduleReader')
    expect(maarivOnlyWhereSaid('kabbalas_shabbos_maariv', "Friday, December 25\n6:00pm Kabbalat Shabbat/Ma'ariv in Person", "6:00pm Kabbalat Shabbat/Ma'ariv in Person")).toBe('kabbalas_shabbos_maariv')
    expect(maarivOnlyWhereSaid('mincha_kabbalas_shabbos_maariv', "Mincha, Kabbalat Shabbat & Ma'ariv Services\n\nFriday, Dec 25 7:30pm", 'Friday, Dec 25 7:30pm')).toBe('mincha_kabbalas_shabbos_maariv')
    expect(maarivOnlyWhereSaid('mincha_kabbalas_shabbos_maariv', 'Minha, Kabbalat Shabbat & Arbit 4:15', 'Minha, Kabbalat Shabbat & Arbit 4:15')).toBe('mincha_kabbalas_shabbos_maariv')
  })
  it('leaves a picture’s line, and every other name, alone', async () => {
    const { maarivOnlyWhereSaid } = await import('./scheduleReader')
    expect(maarivOnlyWhereSaid('kabbalas_shabbos_maariv', null, 'Shabbat service 7:00')).toBe('kabbalas_shabbos_maariv')
    expect(maarivOnlyWhereSaid('mincha_maariv', 'Evening minyan 6:00', 'Evening minyan 6:00')).toBe('mincha_maariv')
  })
})

// The steady wrong lines, gone through one by one (the user, Dec 23:
// "Yes, go through them"). Made-up pages.
describe('a Mincha at candle lighting is Friday’s', () => {
  const days = { today: '2026-12-23', days: Array.from({ length: 11 }, (_, i) => ({ date: `2026-12-${String(21 + i).padStart(2, '0')}`, names: [] })) }
  let n = 0
  const read = (times: unknown[], text: string) => tidyRegularReading({ kind: 'week', times }, { text }, days, () => `c${++n}`).times.map((t) => `${t.tefillah} ${t.date} ${t.time}`)
  it('goes on the Friday when it came back on the Shabbos', () => {
    const page = 'Next Shabbos\nParshas Vayechi\nMinchah, Candle Lighting 4:30 pm\nShacharis 8:30 am\nMinchah 4:00 pm'
    const got = read(
      [
        { tefillah: 'mincha', date: '2026-12-26', time: '4:30 pm', quote: 'Minchah, Candle Lighting 4:30 pm' },
        { tefillah: 'mincha', date: '2026-12-26', time: '4:00 pm', quote: 'Minchah 4:00 pm' },
      ],
      page,
    )
    expect(got).toContain('mincha 2026-12-25 4:30 pm')
    // Shabbos's own Mincha stays on Shabbos.
    expect(got).toContain('mincha 2026-12-26 4:00 pm')
    expect(got).not.toContain('mincha 2026-12-26 4:30 pm')
  })
})

describe('a time given for the week', () => {
  it('is kept past the last date the reading named, to its Thursday', () => {
    const days = { today: '2026-12-23', days: Array.from({ length: 12 }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10), names: [] })) }
    let n = 0
    const r = tidyRegularReading(
      { kind: 'week', from: '2026-12-25', to: '2026-12-27', times: [{ tefillah: 'mincha', date: '2026-12-25', time: '5:26pm', quote: 'Mincha: 5:26' }, { tefillah: 'mincha', date: '2026-12-27', time: '5:25pm', quote: 'Mincha for the week:5:25' }] },
      { pdf: 'x' },
      days,
      () => `w${++n}`,
    )
    expect(r.times.map((t) => t.date)).toEqual(['2026-12-25', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
  })
  it('is each weekday’s from its box to Thursday, where the day has none of its own', async () => {
    const { forTheWeek } = await import('./scheduleReader')
    const got = forTheWeek([
      { tefillah: 'mincha', date: '2026-12-27', time: '5:25', quote: 'Mincha for the week:5:25' },
      { tefillah: 'mincha', date: '2026-12-29', time: '1:30', quote: 'Early Mincha 1:30' },
      { tefillah: 'shacharis', date: '2026-12-27', time: '8:00', quote: 'Shacharis 8:00' },
    ]) as { tefillah: string; date: string; time: string }[]
    expect(got.filter((t) => t.tefillah === 'mincha').map((t) => `${t.date} ${t.time}`).sort()).toEqual(['2026-12-27 5:25', '2026-12-28 5:25', '2026-12-29 1:30', '2026-12-30 5:25', '2026-12-31 5:25'])
    // Never Friday or Shabbos, and nothing for a line that doesn't say the week.
    expect(got.some((t) => t.date > '2026-12-31')).toBe(false)
    expect(got.filter((t) => t.tefillah === 'shacharis')).toHaveLength(1)
  })
})

// The fourth set-aside batch's faults (Dec 23; the user: "if we can fix
// the other issues there that would be great"). Made-up pages.
describe('the fourth batch: names, words for a time, holidays on one line, a minyan leaned on', () => {
  const days = { today: '2026-12-23', days: Array.from({ length: 12 }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10), names: [] })) }
  let n = 0
  const read = (kind: string, times: unknown[], text: string) => tidyRegularReading({ kind, times }, { text }, days, () => `f${++n}`).times.map((t) => `${t.tefillah} ${t.date ?? t.days.join(',')} ${t.time}`)

  it('names a calendar’s "Friday Night Services" Kabbalas Shabbos, from the line above its time', () => {
    const page = 'Friday Night Services\nFriday, Dec 25th 6:15p to 7:00p\nMORE INFO\nBook Club\nFriday, Jan 1st 6:15p to 7:00p'
    const got = read('week', [{ tefillah: 'other', date: '2026-12-25', time: '6:15p', quote: 'Friday, Dec 25th 6:15p to 7:00p' }, { tefillah: 'other', date: '2027-01-01', time: '6:15p', quote: 'Friday, Jan 1st 6:15p to 7:00p' }], page)
    expect(got).toContain('kabbalas_shabbos 2026-12-25 6:15p')
    // What the line above doesn't name stays as it came.
    expect(got).toContain('other 2027-01-01 6:15p')
  })

  it('drops "Friday night" given as a time', () => {
    const page = 'On Friday night, we gather in our sanctuary.\nShabbat Morning 10:30am'
    const got = read('schedule', [{ tefillah: 'kabbalas_shabbos', days: ['fri'], time: 'Friday night', quote: 'On Friday night, we gather in our sanctuary.' }, { tefillah: 'shacharis', days: ['sat'], time: '10:30am', quote: 'Shabbat Morning 10:30am' }], page)
    expect(got).toEqual(['shacharis sat 10:30am'])
  })

  it('gives a time to each holiday its line names that falls in the days asked about', async () => {
    const { forNamedHolidays } = await import('./scheduleReader')
    const quote = '8:45 AM Sunday and secular holidays: New Year’s Day, Memorial Day, Thanksgiving Day, and Christmas Day'
    const dates = days.days.map((d) => d.date)
    const got = forNamedHolidays([{ tefillah: 'shacharis', date: '2027-01-01', time: '8:45 AM', quote }, { tefillah: 'shacharis', date: '2026-12-28', time: '7:30 AM', quote: '7:30 AM Monday – Friday' }], dates) as { date: string; time: string }[]
    expect(got.map((t) => `${t.date} ${t.time}`).sort()).toEqual(['2026-12-25 8:45 AM', '2026-12-28 7:30 AM', '2027-01-01 8:45 AM'])
    // A line that names one holiday, or a time on no holiday, adds nothing.
    expect(forNamedHolidays([{ tefillah: 'shacharis', date: '2027-01-01', time: '9:00 AM', quote: 'New Year’s Day 9:00 AM' }], dates)).toHaveLength(1)
    expect(forNamedHolidays([{ tefillah: 'shacharis', date: '2026-12-28', time: '8:45 AM', quote }], dates)).toHaveLength(1)
  })

  it('drops a time that leans on a minyan the page doesn’t give, and keeps one beside its minyan', () => {
    const page = 'Mincha (Sun-Thu):\nLoading...\nMaariv (Sun-Thu): After Mincha'
    expect(read('week', [{ tefillah: 'maariv', date: '2026-12-23', time: 'After Mincha', quote: 'Maariv (Sun-Thu): After Mincha' }, { tefillah: 'maariv', date: '2026-12-24', time: 'After Mincha', quote: 'Maariv (Sun-Thu): After Mincha' }], page)).toEqual([])
    const whole = 'Mincha Sun-Thu 4:30 PM\nMaariv Sun-Thu immediately following Mincha'
    const got = read('schedule', [{ tefillah: 'mincha', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: '4:30 PM', quote: 'Mincha Sun-Thu 4:30 PM' }, { tefillah: 'maariv', days: ['sun', 'mon', 'tue', 'wed', 'thu'], time: 'immediately following Mincha', quote: 'Maariv Sun-Thu immediately following Mincha' }], whole)
    expect(got).toHaveLength(2)
  })
})
