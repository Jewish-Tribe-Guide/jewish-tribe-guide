import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/lib/communityStore', () => ({
  listCommunities: async () => [{ slug: 'philly', name: 'Philly Jewish Guide' }],
}))
const getSiteSettings = vi.fn(async () => (await import('@/lib/siteSettings')).SITE_SETTINGS_DEFAULTS)
const listApprovedResources = vi.fn(async () => [])
vi.mock('@/lib/siteSettingsStore', () => ({ getSiteSettings }))
vi.mock('@/lib/resourceStore', () => ({ listApprovedResources }))
vi.mock('@/app/[community]/HomeScreen', () => ({ default: () => null }))

const { knownParams } = await import('./knownCommunity')
const { default: HomePage } = await import('@/app/[community]/page')

beforeEach(() => vi.clearAllMocks())

describe('knownParams', () => {
  it('hands back a known community’s params', async () => {
    expect(await knownParams(Promise.resolve({ community: 'philly', slug: 'bakeries' }))).toEqual({
      community: 'philly',
      slug: 'bakeries',
    })
  })

  it('answers 404 for anything else', async () => {
    await expect(knownParams(Promise.resolve({ community: 'wp-config.php.bak' }))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(knownParams(Promise.resolve({ community: 'wp-admin' }))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

// Dec 10: a scanner's /wp-config.php.bak reached Supabase as a community,
// and its firewall's block page went to Sentry.
describe('a community page for a community that doesn’t exist', () => {
  it('asks the database nothing', async () => {
    const params = Promise.resolve({ community: 'wp-config.php.bak' })
    await expect(HomePage({ params } as Parameters<typeof HomePage>[0])).rejects.toThrow('NEXT_NOT_FOUND')
    expect(getSiteSettings).not.toHaveBeenCalled()
    expect(listApprovedResources).not.toHaveBeenCalled()
  })

  it('still reads them for a real one', async () => {
    const params = Promise.resolve({ community: 'philly' })
    await HomePage({ params } as Parameters<typeof HomePage>[0])
    expect(getSiteSettings).toHaveBeenCalledWith('philly')
  })
})

// Every page under [community] reads its params through knownParams, so a
// new page can't send an unknown community's slug to the database.
describe('every community page', () => {
  const root = join(process.cwd(), 'src/app/[community]')
  const pages: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (name === 'page.tsx') pages.push(path)
    }
  }
  walk(root)

  it('finds the pages', () => {
    expect(pages.length).toBeGreaterThan(10)
  })

  it.each(pages.map((p) => [p.slice(root.length)]))('%s reads its params through knownParams', (rel) => {
    const source = readFileSync(join(root, rel), 'utf8')
    expect(source).not.toMatch(/await\s+(props\.)?params\b/)
  })
})
