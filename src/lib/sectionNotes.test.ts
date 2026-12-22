import { describe, expect, it, vi } from 'vitest'
import { buildNotes, pageLines, readSectionNotes } from './sectionNotes'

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
})

describe('buildNotes', () => {
  it('gives the same note whichever lines each reading chose (the two runs of Dec 22)', () => {
    const friday = pick([3])
    const door = pick([4, 5])
    const whole = 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com Keep the front door closed at all times'
    expect(buildNotes([friday, door], sections, lines)).toEqual({ menNotes: whole })
    expect(buildNotes([door, friday], sections, lines)).toEqual({ menNotes: whole })
  })

  it('writes only the page’s own lines, in the page’s order, each once', () => {
    const n = buildNotes([pick([5, 3, 3, 99, 0])], sections, lines)!
    expect(n.menNotes).toBe('Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins Keep the front door closed at all times')
  })

  it('keeps a line the listing’s note already holds when a later reading skips it, so a note never shuffles', () => {
    const listed = { menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com' }
    // The reading chose only the door line: the note gains it and loses nothing.
    expect(buildNotes([pick([5])], sections, lines, listed)!.menNotes).toBe(`${listed.menNotes} Keep the front door closed at all times`)
    // It chose only what the note has: the listing's note, untouched.
    expect(buildNotes([pick([4])], sections, lines, { menNotes: `${listed.menNotes}\n` })!.menNotes).toBe(`${listed.menNotes}\n`)
  })

  it('gives a section the page says nothing of no note, even when the listing has one', () => {
    expect(buildNotes([pick([])], sections, lines, { menNotes: 'Keep the front door closed at all times' })).toEqual({})
  })

  it('is null when no reading came back as one, and uses the one that did', () => {
    expect(buildNotes([null, { proposals: [] }], sections, lines)).toBeNull()
    expect(buildNotes([null, pick([3])], sections, lines)).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins' })
  })
})

describe('readSectionNotes', () => {
  it('asks twice and joins the two readings', async () => {
    const answers = [pick([3]), pick([4])]
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] }))) as unknown as typeof fetch
    const notes = await readSectionNotes('B’nai Sephardim', sections, page, { apiKey: 'k', fetchImpl })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(notes).toEqual({ menNotes: 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.mybnai.com' })
  })
})
