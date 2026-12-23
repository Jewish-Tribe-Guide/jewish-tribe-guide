import { describe, expect, it, vi } from 'vitest'
import { buildNotes, pageLines, readSectionNotes, sectionNotesPrompt } from './sectionNotes'

const sections = [{ key: 'menNotes', label: "Men's" }, { key: 'womenApptNotes', label: "Women's" }]
// B'nai Sephardim's men's page, as it reads.
const page = [
  'Men’s Mikveh',
  'Monday – Thursday: 5:30 am – 10:00 am',
  'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins',
  'To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com',
  'Keep the front door closed at all times',
  'Donate',
].join('\n')
const lines = pageLines(page)
const pick = (men: number[], women: number[] = []) => ({ notes: [{ section: 'menNotes', lines: men }, { section: 'womenApptNotes', lines: women }] })

describe('pageLines', () => {
  it('numbers the page’s own lines and cuts a long paragraph at its sentences', () => {
    expect(lines).toHaveLength(6)
    const long = `${'By appointment only. '.repeat(20)}Call ahead.`
    const cut = pageLines(long)
    expect(cut.length).toBe(21)
    expect(cut[20]).toBe('Call ahead.')
  })

  // Chabad of New Orleans, Dec 22: the sentence with the email address was
  // cut at the dot inside it, and the note began "com or text or Whatsapp".
  it('doesn’t cut a sentence at a dot inside an address or a price', () => {
    const long = `The mikvah is available for women every evening by reservation only. To make a private appointment to use the mikvah, email mikvah@example.com or text Mrs. Cohen, or reach out directly to the attendant on duty. The fee is $30.00 (cash or check). ${'All information will be kept strictly confidential and private. '.repeat(3)}`
    const cut = pageLines(long)
    expect(cut[0]).toBe('The mikvah is available for women every evening by reservation only.')
    expect(cut.some((l) => l.startsWith('To make a private appointment') && l.includes('mikvah@example.com or text'))).toBe(true)
    expect(cut.some((l) => /^com or text/.test(l))).toBe(false)
    expect(cut).toContain('The fee is $30.00 (cash or check).')
    // Nothing of the paragraph is lost.
    expect(cut.join(' ')).toBe(long.trim())
  })
})

describe('buildNotes', () => {
  const friday = pick([3])
  const door = pick([4, 5])
  const all = pick([3, 4, 5])
  const whole = 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com Keep the front door closed at all times'

  it('gives the same note whichever reading skipped which line (the two runs of Dec 22)', () => {
    expect(buildNotes([friday, all, door], sections, lines)).toEqual({ menNotes: whole })
    expect(buildNotes([all, door, friday], sections, lines)).toEqual({ menNotes: whole })
    expect(buildNotes([door, friday, all], sections, lines)).toEqual({ menNotes: whole })
  })

  it('leaves out a line only one reading in three took', () => {
    expect(buildNotes([pick([3, 6]), pick([3]), pick([3])], sections, lines)).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins' })
  })

  it('writes only the page’s own lines, in the page’s order, each once', () => {
    const n = buildNotes([pick([5, 3, 3, 99, 0])], sections, lines)!
    expect(n.menNotes).toBe('Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins Keep the front door closed at all times')
  })

  it('keeps a line the listing’s note already holds while any reading still chooses it, so a note never shuffles', () => {
    const listed = { menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com' }
    // Most chose only the door line; one still chose Friday and the QR line.
    expect(buildNotes([pick([5]), pick([5]), pick([3, 4, 5])], sections, lines, listed)!.menNotes).toBe(`${listed.menNotes} Keep the front door closed at all times`)
    // They chose only what the note has: the listing's note, untouched.
    expect(buildNotes([pick([4])], sections, lines, { menNotes: `${listed.menNotes}\n` })!.menNotes).toBe(`${listed.menNotes}\n`)
  })

  it('gives a section the page says nothing of no note, even when the listing has one', () => {
    expect(buildNotes([pick([])], sections, lines, { menNotes: 'Keep the front door closed at all times' })).toEqual({})
  })

  it('gives no note to a section most readings say the place doesn’t have (Scarsdale: "We do not allow Toiveling")', () => {
    const no = (men: number[]) => ({ ...pick(men), not_offered: ['menNotes'] })
    expect(buildNotes([no([4]), no([]), pick([4])], sections, lines)).toEqual({})
    expect(buildNotes([no([4]), pick([4]), pick([4])], sections, lines)).toEqual({ menNotes: 'To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com' })
  })

  it('decides a line once: its answer is kept, whatever later readings say', () => {
    const answers = new Map<string, boolean>()
    const kept = { recall: (sec: string, line: string) => answers.get(`${sec}|${line}`), keep: (sec: string, line: string, takes: boolean) => void answers.set(`${sec}|${line}`, takes) }
    // First read: the Friday line by all three, the door line by one only.
    const first = buildNotes([pick([3, 5]), pick([3]), pick([3])], sections, lines, {}, kept)
    expect(first).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins' })
    // Later the readings lean the other way on both: the note is the same.
    const later = buildNotes([pick([3, 5]), pick([5]), pick([5])], sections, lines, {}, kept)
    expect(later).toEqual(first)
    // A line never asked about before is decided by this read.
    expect(buildNotes([pick([3, 4]), pick([4]), pick([4])], sections, lines, {}, kept)!.menNotes).toBe('Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com')
  })

  it('is null when no reading came back as one, and uses the ones that did', () => {
    expect(buildNotes([null, { proposals: [] }], sections, lines)).toBeNull()
    expect(buildNotes([null, pick([3])], sections, lines)).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins' })
  })
})

describe('readSectionNotes', () => {
  it('asks five times and keeps what most readings chose', async () => {
    const answers = [pick([3]), pick([3, 4]), pick([4, 5]), pick([3, 4]), pick([6])]
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] }))) as unknown as typeof fetch
    const notes = await readSectionNotes('B’nai Sephardim', sections, page, { apiKey: 'k', fetchImpl })
    expect(fetchImpl).toHaveBeenCalledTimes(5)
    expect(notes).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com' })
  })
})

// Dec 22, the set-aside mikvahs: a page that says how to book the mikvah
// and nothing of men or of dishes gave the same note under every section.
// A made-up page here.
describe('a note copied across sections', () => {
  const three = [{ key: 'women', label: 'Women’s' }, { key: 'men', label: 'Men’s' }, { key: 'keilim', label: 'Keilim' }]
  const booking = pageLines(['Mikvah', 'Use of the mikvah is by appointment only.', 'To schedule, call the office.', 'Men’s Club', 'Dishes may be immersed on weekday mornings.'].join('\n'))
  const all = (shows: Record<string, number | null>) => ({ notes: three.map((s) => ({ section: s.key, lines: [2, 3], shows: shows[s.key] ?? null })) })

  it('stays with the first section when the page shows none apart', () => {
    const notes = buildNotes([all({}), all({}), all({})], three, booking)
    expect(Object.keys(notes ?? {})).toEqual(['women'])
  })

  it('is a section’s too where most readings point at a line of its own that shows it', () => {
    const notes = buildNotes([all({ keilim: 5 }), all({ keilim: 5 }), all({})], three, booking)
    expect(Object.keys(notes ?? {}).sort()).toEqual(['keilim', 'women'])
    // One reading in three isn’t most, and a line every section points at shows none of them.
    expect(Object.keys(buildNotes([all({ men: 4 }), all({}), all({})], three, booking) ?? {})).toEqual(['women'])
    expect(Object.keys(buildNotes([all({ women: 1, men: 1, keilim: 1 }), all({ women: 1, men: 1, keilim: 1 })], three, booking) ?? {})).toEqual(['women'])
  })

  // Dec 22: asked inside each note, "shows" made the AI give no lines at
  // all (every made-up page came back empty, and four set-aside pages
  // lost their note). It is its own answer beside the notes now.
  it('reads where a line shows a section from its own answer, beside the notes', () => {
    const r = { notes: three.map((s) => ({ section: s.key, lines: [2, 3] })), shows: { women: null, men: null, keilim: 5 } }
    expect(Object.keys(buildNotes([r, r, r], three, booking) ?? {}).sort()).toEqual(['keilim', 'women'])
    const [system] = [sectionNotesPrompt(three)]
    expect(system).toMatch(/Give a section its lines whether or not a line shows it/)
  })

  // Scarsdale (Dec 22): one line speaks for both by name.
  it('is both sections’ when the line the readings point at names each', () => {
    const both = pageLines(['Mikveh', 'The Mikveh is by appointment only for Men and Women.', 'Please call the office.'].join('\n'))
    const two = [{ key: 'women', label: 'Women’s' }, { key: 'men', label: 'Men’s' }]
    const r = { notes: two.map((s) => ({ section: s.key, lines: [2, 3], shows: 2 })) }
    expect(Object.keys(buildNotes([r, r, r], two, both) ?? {}).sort()).toEqual(['men', 'women'])
    // "Women" doesn't name men: a women's line shows no men's section.
    const womenOnly = pageLines(['Mikveh', 'Appointments for women are made online.', 'Please call the office.'].join('\n'))
    expect(Object.keys(buildNotes([r, r, r], two, womenOnly) ?? {})).toEqual(['women'])
  })

  it('and where the listing already has a note for it, or the section has lines of its own', () => {
    expect(Object.keys(buildNotes([all({}), all({})], three, booking, { men: 'By appointment.' }) ?? {}).sort()).toEqual(['men', 'women'])
    const own = { notes: [{ section: 'women', lines: [2, 3] }, { section: 'men', lines: [2] }, { section: 'keilim', lines: [5] }] }
    expect(Object.keys(buildNotes([own, own], three, booking) ?? {}).sort()).toEqual(['keilim', 'men', 'women'])
  })
})

