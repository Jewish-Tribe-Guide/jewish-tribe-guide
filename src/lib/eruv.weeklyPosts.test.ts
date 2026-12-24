import { describe, it, expect } from 'vitest'
import { readStatus } from './eruv'

// A page that keeps its past weeks, newest first (Dec 23: three of ten
// eruv sites tried post this way, and the reader gave their status with
// no date, or would have called it unclear after one week down). Made-up
// pages in those shapes.
describe('an eruv page of weekly posts', () => {
  it('takes each post’s date from right after its sentence, a Shabbos of two days as its first', () => {
    const page = 'Latest status: The eruv is UP for December 18-19, 2026, Parashat Vayigash Candlelighting: 4:33 The eruv is UP for December 11-12, 2026, Parashat Miketz'
    expect(readStatus(page)).toEqual({ status: 'up', words: 'The eruv is UP', postedOn: '2026-12-18' })
  })

  it('takes a post’s date from above its sentence, never the next post’s', () => {
    const page = 'Status History Shabbat Vayigash December 18, 2026 : 10:04 am Dec 18-19 2026 9 Tevet 5787 The Eruv is UP. Shabbat Chanukah December 11, 2026 : 10:10 am Dec 11-12 2026 2 Tevet 5787 The Eruv is UP.'
    expect(readStatus(page).postedOn).toBe('2026-12-18')
  })

  it('the newest post is the status, though an older week was down', () => {
    const page = 'The eruv is UP for December 18-19, 2026. The eruv is DOWN for December 11-12, 2026. The eruv is UP for December 4-5, 2026.'
    expect(readStatus(page)).toMatchObject({ status: 'up', postedOn: '2026-12-18' })
    const down = 'The eruv is DOWN for December 18-19, 2026. The eruv is UP for December 11-12, 2026.'
    expect(readStatus(down)).toMatchObject({ status: 'down', postedOn: '2026-12-18' })
  })

  it('two sentences that disagree and aren’t dated weeks are still unclear', () => {
    expect(readStatus('The eruv is up. Notice: the eruv is down near Main Street.').status).toBe('unknown')
    // The same date on both: one week saying two things.
    expect(readStatus('The eruv is UP for December 18, 2026. The eruv is DOWN for December 18, 2026.').status).toBe('unknown')
    // An older post first is not "the newest".
    expect(readStatus('The eruv is UP for December 11, 2026. The eruv is DOWN for December 18, 2026.').status).toBe('unknown')
  })

  it('one page saying it twice keeps the date written after it', () => {
    expect(readStatus('The Eruv is up! Last updated: Thursday, December 17, 2026. Reminder: the Eruv is up.')).toMatchObject({ status: 'up', postedOn: '2026-12-17' })
  })
})
