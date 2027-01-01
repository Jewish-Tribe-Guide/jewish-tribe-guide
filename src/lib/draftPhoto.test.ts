import { beforeEach, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { makeCategory } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({ fetch: vi.fn(), upload: vi.fn(), photo: true }))
vi.mock('./menuReader', () => ({ publicFetch: m.fetch }))
vi.mock('./serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('./categoryStore', () => ({ listCategoriesUncached: async () => [makeCategory({ id: 'food', detailFields: m.photo ? [{ key: 'photo', label: 'Photo', type: 'image' }] : [] })] }))
vi.mock('./supabase/admin', () => ({ getAdminClient: () => ({ storage: { createBucket: async () => ({ error: null }), from: () => ({ upload: m.upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://ours.example/${p}` } }) }) } }) }))
const { asPhoto, withPhoto } = await import('./draftPhoto')

const picture = (width: number, height: number, mark: string | null) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(mark ? [{ input: { create: { width: Math.ceil(width / 2), height, channels: 4, background: mark } }, gravity: 'west' }] : [])
    .png()
    .toBuffer()
const draft = () => ({ category: 'food', name: 'Made-up Cafe', details: { s: 'Cafe' }, draft: { given: 'x', sources: {}, look: [], logo: 'https://cafe.example/logo.png' } }) as never as Parameters<typeof withPhoto>[1]

beforeEach(() => {
  m.photo = true
  m.fetch.mockReset()
  m.upload.mockReset().mockResolvedValue({ error: null })
})

it('a wide logo is whole, in a square, on white', async () => {
  const out = await asPhoto(await picture(400, 80, '#0044aa'))
  expect(await sharp(out!).metadata()).toMatchObject({ width: 400, height: 400 })
  const { data } = await sharp(out!).raw().toBuffer({ resolveWithObject: true })
  expect([...data.subarray(0, 3)]).toEqual([255, 255, 255])
})
it('a tiny one, and a white one nobody could see, are no photo', async () => {
  expect(await asPhoto(await picture(32, 32, '#0044aa'))).toBeNull()
  expect(await asPhoto(await picture(300, 100, '#ffffff'))).toBeNull()
})
it('is kept in our own storage and put on the place', async () => {
  m.fetch.mockResolvedValue(new Response(new Uint8Array(await picture(200, 200, '#0044aa'))))
  expect((await withPhoto('x', draft())).details).toEqual({ s: 'Cafe', photo: expect.stringMatching(/^https:\/\/ours\.example\/listing-photo\//) })
})
it('a place is filed without one when its site doesn’t give it, or its category has no photo', async () => {
  m.fetch.mockRejectedValue(new TypeError('fetch failed'))
  expect((await withPhoto('x', draft())).details).toEqual({ s: 'Cafe' })
  m.fetch.mockResolvedValue(new Response('<html>Sign in</html>'))
  expect((await withPhoto('x', draft())).details).toEqual({ s: 'Cafe' })
  m.photo = false
  m.fetch.mockClear()
  await withPhoto('x', draft())
  expect(m.fetch).not.toHaveBeenCalled()
  expect(m.upload).not.toHaveBeenCalled()
})
