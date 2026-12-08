import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addedSince, isHidden, readOnSite } from './hiddenPlaces'

describe('a hidden place', () => {
  it('is one with hidden_at set', () => {
    expect(isHidden({ hidden_at: '2026-12-08T12:00:00Z' })).toBe(true)
    expect(isHidden({ hidden_at: null })).toBe(false)
    expect(isHidden({})).toBe(false)
  })

  it('was never on the site if it was hidden within ten minutes of being added', () => {
    expect(addedSince('2026-12-08T12:00:00.000Z')).toBe('2026-12-08T11:50:00.000Z')
  })
})

describe('readOnSite', () => {
  it('asks once with the filter when the column is there', async () => {
    const asked: boolean[] = []
    const got = await readOnSite(async (onSite) => (asked.push(onSite), { data: 1, error: null }))
    expect(asked).toEqual([true])
    expect(got.data).toBe(1)
  })

  // Before migration 137 runs, the filter names a column that isn't there:
  // the page still works, with nothing hidden.
  it('asks again without it before migration 137', async () => {
    const asked: boolean[] = []
    const got = await readOnSite(async (onSite) => {
      asked.push(onSite)
      return onSite ? { data: null, error: { message: 'column resource.hidden_at does not exist' } } : { data: 2, error: null }
    })
    expect(asked).toEqual([true, false])
    expect(got.data).toBe(2)
  })

  it('passes any other error through', async () => {
    const got = await readOnSite(async () => ({ data: null, error: { message: 'boom' } }))
    expect(got.error?.message).toBe('boom')
  })
})

// Only the watches and the admin's own pages read hidden places. A public
// page that asked withHidden would put a hidden place back on the site.
const READS_HIDDEN = [
  'src/app/api/admin/main-dishes/route.ts',
  'src/app/api/admin/watches/hospitals/route.ts',
  'src/app/api/admin/watches/kosher/route.ts',
  'src/app/api/admin/watches/newsletters/route.ts',
  'src/app/api/admin/watches/route.ts',
  'src/lib/listingPageRun.ts',
  'src/lib/listingReads.ts',
  'src/lib/newsletterRun.ts',
]

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('who reads hidden places', () => {
  it('only the watches and admin pages ask withHidden', () => {
    const asking = sources('src').filter((f) => /withHidden:\s*true/.test(readFileSync(f, 'utf8')))
    expect(asking.sort()).toEqual([...READS_HIDDEN].sort())
  })
})
