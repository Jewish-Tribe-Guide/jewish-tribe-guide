import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMUNITIES, TEST_WRITES, scrubEmails, seedFrom } from './make-test-seed.mjs'

describe('scrubEmails', () => {
  it('replaces every address, at any depth, the same one the same way', () => {
    const out = scrubEmails({ a: 'Call Jo@Mail.com', b: [{ c: 'jo@mail.com or x@y.org' }], n: 3 })
    expect(out).toEqual({ a: 'Call person1@example.test', b: [{ c: 'person1@example.test or person2@example.test' }], n: 3 })
  })
})

describe('seedFrom', () => {
  const tables = {
    community: [
      { slug: 'philly', admin_emails: ['real@gmail.com'], preview_token: 'secret' },
      { slug: 'e2e-delete-1', admin_emails: [] },
    ],
    category: [
      { community_id: 'philly', id: 'grocery' },
      { community_id: 'philly', id: 'integration-test-abc' },
      { community_id: 'e2e-delete-1', id: 'eruv' },
    ],
    resource: [
      { id: 'r1', community_id: 'philly', category: 'grocery', name: 'Market', submitted_by: { email: 'a@b.com' } },
      { id: 'r2', community_id: 'philly', category: 'integration-test-abc', name: 'Fixture' },
      { id: 'r3', community_id: 'philly', category: 'grocery', name: 'ZZ Found try' },
    ],
    watch: [
      { community_id: 'philly', resource_id: 'r1' },
      { community_id: 'philly', resource_id: 'r3' },
    ],
    form: [
      { community_id: 'philly', id: 'volunteer' },
      { community_id: 'philly', id: 'e2e-test-form' },
    ],
    content_stamp: [{ id: 'all' }, { id: 'c:philly' }, { id: 'c:e2e-writes' }],
    activity: [
      { id: 1, community_id: 'philly', resource_id: 'r1', created_at: '2026-11-01', actor_email: 'a@b.com', submission_id: 's1', hidden_at: null },
      { id: 2, community_id: 'philly', resource_id: 'r2', created_at: '2026-11-02', actor_email: null, submission_id: null, hidden_at: null },
      { id: 3, community_id: 'philly', resource_id: 'r1', created_at: '2026-11-03', actor_email: null, submission_id: null, hidden_at: '2026-11-04' },
    ],
  }
  const seed = seedFrom(tables)

  it('keeps the real communities and their content, nothing of tests', () => {
    expect(seed.community.map((c: { slug: string }) => c.slug)).toEqual(['philly'])
    expect(seed.category.map((c: { id: string }) => c.id)).toEqual(['grocery'])
    expect(seed.resource.map((r: { id: string }) => r.id)).toEqual(['r1'])
    expect(seed.watch).toEqual([{ community_id: 'philly', resource_id: 'r1' }])
    expect(seed.form.map((f: { id: string }) => f.id)).toEqual(['volunteer'])
    expect(seed.content_stamp.map((s: { id: string }) => s.id)).toEqual(['all', 'c:philly'])
  })

  it('keeps changes to kept listings, shown ones only, with no one named', () => {
    expect(seed.activity).toEqual([
      { id: 1, community_id: 'philly', resource_id: 'r1', created_at: '2026-11-01', actor_email: null, submission_id: null, hidden_at: null },
    ])
  })

  it('leaves no real email, submitter or preview token', () => {
    expect(JSON.stringify(seed)).not.toMatch(/gmail|a@b\.com|secret/)
    expect(seed.resource[0].submitted_by).toBeNull()
    expect(seed.community[0].preview_token).toBe('00000000-0000-4000-8000-000000000001')
  })
})

// The committed seed is published with the repo. Whatever made it, it must
// hold no real address and no test leftover.
describe('supabase/seed as committed', () => {
  const dir = 'supabase/seed/tables'
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))

  it('is there', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  for (const file of files) {
    it(`${file} holds only made-up emails and no test rows`, () => {
      const text = readFileSync(join(dir, file), 'utf8')
      const emails = text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []
      expect(emails.filter((e) => !e.endsWith('@example.test'))).toEqual([])
      expect(text).not.toMatch(/Integration Test|integration-test-|vote-test-|"e2e-|ZZ Found/)
      expect(text).not.toMatch(TEST_WRITES)
      for (const row of JSON.parse(text) as Array<{ community_id?: string | null }>) {
        if (row.community_id != null) expect(COMMUNITIES).toContain(row.community_id)
      }
    })
  }
})

// Nov 26: About's body in the seed was a cache test's marker, left by a run
// cut off before its finally put the row back.
describe('what the write suites save', () => {
  it('a backup still holding it is refused, not seeded', () => {
    const page = [{ slug: 'about', community_id: null, body: 'Mid-regeneration check 1795270976731 round 2' }]
    expect(() => seedFrom({ page })).toThrow(/page holds what a test wrote/)
    expect(() => seedFrom({ page: [{ ...page[0], body: '<p>About the guide</p>' }] })).not.toThrow()
  })

  // Every time-stamped text a write suite builds is one TEST_WRITES knows,
  // so a new one can't reach the seed unnoticed.
  const suites = ['e2e-cache', 'e2e-admin-write', 'e2e-form']
  const literals = suites.flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => readFileSync(join(dir, f), 'utf8').match(/`[^`]*\$\{(?:Date\.now\(\)[^}]*|stamp|suffix)\}[^`]*`/g) ?? []),
  )
  it('finds the suites’ stamped texts', () => {
    expect(literals.length).toBeGreaterThan(5)
  })
  for (const lit of literals) {
    const sample = lit.slice(1, -1).replace(/\$\{[^}]*\}/g, '12345')
    // Only stamps, nothing written round them: a suffix, not a text.
    if (!/[A-Za-z]{3}/.test(lit.slice(1, -1).replace(/\$\{[^}]*\}/g, ''))) continue
    // An address is the email check's (made-up ones only).
    if (sample.includes('@')) continue
    it(`knows ${lit}`, () => {
      expect(sample).toMatch(TEST_WRITES)
    })
  }
})

describe('a backup from before the eruvs were listings', () => {
  const page = { community_id: 'philly', id: 'eruv-information', kind: 'eruv', fields: [{ key: 'covers', label: 'Where it goes', type: 'textarea' }] }
  const eruv = { community_id: 'philly', id: 'center-city', name: 'Center City Eruv', covers: 'Center City', status_url: 'https://cc.example', line_url: null, active: true }
  it('gives the seed each eruv as a listing in its page, and the page its two fields', () => {
    const seed = seedFrom({ category: [page], eruv: [eruv], resource: [] })
    expect(seed.resource.map((r: { name: string; category: string }) => [r.name, r.category])).toEqual([['Center City Eruv', 'eruv-information']])
    expect(seed.category[0].fields.map((f: { key: string }) => f.key)).toEqual(['eruvStatus', 'covers', 'eruvMap'])
  })
  it('not twice, once the backup has the listing', () => {
    const once = seedFrom({ category: [structuredClone(page)], eruv: [eruv], resource: [] }).resource
    expect(seedFrom({ category: [structuredClone(page)], eruv: [eruv], resource: once }).resource).toHaveLength(1)
  })
})
