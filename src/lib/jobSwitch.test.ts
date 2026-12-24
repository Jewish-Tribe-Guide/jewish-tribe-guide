import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ listWatches: vi.fn(), addWatch: vi.fn(), removeWatch: vi.fn() }))
vi.mock('./watchStore', () => ({ listWatches: m.listWatches, addWatch: m.addWatch, removeWatch: m.removeWatch }))

const { communityWatching, setKindOff, setWatching } = await import('./jobSwitch')
const { WATCH_JOBS } = await import('./watchList')

const marker = (kind: string, id = `m-${kind}`) => ({ id, url: `https://guide.invalid/job-off/${kind}`, createdBy: 'job off' })
beforeEach(() => {
  vi.resetAllMocks()
  m.listWatches.mockResolvedValue({ available: true, watches: [] })
})

describe('a community’s watches, on or off', () => {
  it('every watch is on unless it was turned off', async () => {
    const all = await communityWatching('philly')
    expect(all.map((w) => w.id)).toEqual(WATCH_JOBS.map((j) => j.id))
    expect(all.every((w) => w.on)).toBe(true)
  })

  it('a watch is off when every nightly job in it is off, and not when only one is', async () => {
    const times = WATCH_JOBS.find((j) => j.kinds.length > 1)!
    m.listWatches.mockResolvedValue({ available: true, watches: [marker(times.kinds[0])] })
    expect((await communityWatching('philly')).find((w) => w.id === times.id)?.on).toBe(true)
    m.listWatches.mockResolvedValue({ available: true, watches: times.kinds.map((k) => marker(k)) })
    expect((await communityWatching('philly')).find((w) => w.id === times.id)?.on).toBe(false)
  })

  it('turning one off adds a marker that’s never read, once; turning it on removes it', async () => {
    await setKindOff('philly', 'google', true)
    expect(m.addWatch).toHaveBeenCalledWith('philly', expect.objectContaining({ url: 'https://guide.invalid/job-off/google', createdBy: 'job off', active: false }))
    m.listWatches.mockResolvedValue({ available: true, watches: [marker('google', 'x')] })
    m.addWatch.mockClear()
    await setKindOff('philly', 'google', true)
    expect(m.addWatch).not.toHaveBeenCalled()
    await setKindOff('philly', 'google', false)
    expect(m.removeWatch).toHaveBeenCalledWith('philly', 'x')
  })

  it('a whole watch goes off with every nightly job in it, and one there isn’t is refused', async () => {
    const times = WATCH_JOBS.find((j) => j.kinds.length > 1)!
    expect(await setWatching('philly', times.id, false)).toBe(true)
    expect(m.addWatch.mock.calls.map((c) => c[1].url)).toEqual(times.kinds.map((k) => `https://guide.invalid/job-off/${k}`))
    expect(await setWatching('philly', 'nope', false)).toBe(false)
  })
})
