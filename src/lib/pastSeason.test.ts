import { describe, expect, it } from 'vitest'
import { pastSeason } from './pastSeason'

// Made-up pages, shaped as a shul's season sheet is.
const today = '2026-12-23'

describe('a schedule page for a season that has passed', () => {
  it('is known by its own heading', () => {
    expect(pastSeason('Home\nAbout\nCongregation Example Shabbos Times Nov. 19, 2021 – Jan 6, 2022\nDate\nSidra\nMon., Thu. 6:40', today)).toBe('Nov. 19, 2021 – Jan 6, 2022')
    expect(pastSeason('Winter Davening Schedule, December 1 to March 5, 2025\nShacharis 6:30', today)).toBe('December 1 to March 5, 2025')
  })

  it('isn’t this season’s page, or one a few weeks over', () => {
    expect(pastSeason('Shabbos Times Nov. 20, 2026 – Jan 8, 2027\nShacharis 7:00', today)).toBeNull()
    expect(pastSeason('Fall Minyan Schedule Sep 1 – Nov 30, 2026\nShacharis 7:00', today)).toBeNull()
  })

  it('isn’t a date that heads no times: news, a copyright line, a range far down the page', () => {
    expect(pastSeason('Our trip to Israel, Nov. 19, 2021 – Jan 6, 2022\nShacharis 7:00', today)).toBeNull()
    expect(pastSeason('Daily Minyan Schedule\nShacharis 7:00\n© 2021 Congregation Example', today)).toBeNull()
    expect(pastSeason(`Daily Minyan Schedule\n${'Shacharis 7:00\n'.repeat(70)}Past Shabbos Times Nov. 19, 2021 – Jan 6, 2022`, today)).toBeNull()
  })
})
