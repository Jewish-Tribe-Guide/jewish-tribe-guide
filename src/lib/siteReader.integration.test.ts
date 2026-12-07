import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { mintReadKey } from '../../scripts/mint-read-key.mjs'
import { testDatabase } from '../../scripts/testDatabase.mjs'

// The read-only key the owner's scripts read live with (migration 134,
// scripts/mint-read-key.mjs), against the suite's own local database: it
// reads everything the service key reads, private tables included, and
// every kind of write is refused by the database itself.
//
// Every local Supabase signs with the CLI's published default secret, the
// one its own anon and service keys are made from.
const LOCAL_JWT_SECRET = 'super-secret-jwt-token-with-at-least-32-characters-long'

const db = testDatabase()
const client = (key: string) => createClient(db.url, key, { auth: { persistSession: false } })
const admin = client(db.serviceRoleKey)
const anon = client(db.anonKey)
const reader = client(mintReadKey(LOCAL_JWT_SECRET))

describe('the read-only key', () => {
  it('reads a table the public cannot, row for row', async () => {
    const all = await admin.from('community').select('slug').order('slug')
    expect(all.error).toBeNull()
    expect(all.data!.length).toBeGreaterThan(0)
    const pub = await anon.from('community').select('slug')
    expect(pub.data ?? []).toHaveLength(0)

    const read = await reader.from('community').select('slug').order('slug')
    expect(read.error).toBeNull()
    expect(read.data).toEqual(all.data)
  })

  it('is refused every write', async () => {
    const { data } = await admin.from('community').select('slug, name').limit(1).single()
    const denied = /permission denied/

    const update = await reader.from('community').update({ name: 'changed by the read key' }).eq('slug', data!.slug)
    expect(update.error?.message).toMatch(denied)
    const insert = await reader.from('community').insert({ slug: 'read-key-probe', name: 'x' })
    expect(insert.error?.message).toMatch(denied)
    const remove = await reader.from('community').delete().eq('slug', data!.slug)
    expect(remove.error?.message).toMatch(denied)

    const after = await admin.from('community').select('name').eq('slug', data!.slug).single()
    expect(after.data!.name).toBe(data!.name)
  })

  it('is refused when signed with anything but the project secret', async () => {
    const forged = client(mintReadKey('not-the-project-secret-but-long-enough-to-sign'))
    const read = await forged.from('community').select('slug')
    expect(read.error).not.toBeNull()
  })

  // Hosted Supabase serves the API's description (GET /rest/v1/) to the
  // service key only, and refuses the read key the storage tables, so
  // backup.mjs lists both through migration 135's functions (Dec 7).
  it('lists every table, with its key, as the API describes them', async () => {
    const spec = await fetch(`${db.url}/rest/v1/`, { headers: { apikey: db.serviceRoleKey, authorization: `Bearer ${db.serviceRoleKey}` } })
    const openapi = await spec.json()
    const { data, error } = await reader.rpc('backup_tables')
    expect(error).toBeNull()
    const listed = new Map((data as { name: string; keys: string[] }[]).map((t) => [t.name, t.keys]))
    expect(listed.get('community')).toEqual(['slug'])
    for (const name of listed.keys()) expect(Object.keys(openapi.definitions), name).toContain(name)
    for (const [name, def] of Object.entries(openapi.definitions as Record<string, { properties: Record<string, { description?: string }> }>)) {
      const keys = Object.entries(def.properties).filter(([, p]) => /<pk\/>/.test(p.description ?? '')).map(([c]) => c)
      if (listed.has(name)) expect([...listed.get(name)!].sort(), name).toEqual(keys.sort())
    }
  })

  it('lists the stored files', async () => {
    const { data, error } = await reader.rpc('backup_files')
    expect(error).toBeNull()
    expect(Array.isArray(data)).toBe(true)
  })

  it('keeps both lists from the public', async () => {
    expect((await anon.rpc('backup_tables')).error).not.toBeNull()
    expect((await anon.rpc('backup_files')).error).not.toBeNull()
  })
})
