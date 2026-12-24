import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// A route that can read a shul's page gets 300 seconds. A calendar PDF with
// a band across its days is read whole and then again a week at a time
// (calendarRows.ts): Young Israel of Hillcrest's took ~56s locally and ran
// out of Read now's 60 on a Vercel preview (Dec 20), answering nothing.

/** What reaches a shul page's read (shulPageRead.ts, through
 *  listingPageRun.ts). */
const READS_A_PAGE = /\b(readPageNow|readSiteNow|readOwnSiteNow|readListingPage|readPageFor|proposeFromPage|runListingPageWatch|runAndRecord)\b/

/** Routes that run a watch but only of their own kind, never a shul page. */
const NOT_A_SHUL_PAGE: Record<string, string> = {
  'src/app/api/admin/watches/hospitals/route.ts': "a hospital list's watch",
  'src/app/api/admin/watches/eruv/route.ts': "an eruv's status page",
  'src/app/api/admin/watches/events/route.ts': 'an events page',
}

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return routes(path)
    return name === 'route.ts' ? [path] : []
  })
}

describe('routes that read a page', () => {
  const found = routes('src/app').filter((f) => !(f in NOT_A_SHUL_PAGE) && READS_A_PAGE.test(readFileSync(f, 'utf8')))

  it('are found', () => {
    expect(found).toContain('src/app/api/admin/read-now/route.ts')
  })

  it.each(found)('%s has time for a calendar read a week at a time', (f) => {
    const limit = Number(readFileSync(f, 'utf8').match(/export const maxDuration = (\d+)/)?.[1] ?? 300)
    expect(limit).toBeGreaterThanOrEqual(300)
  })
})
