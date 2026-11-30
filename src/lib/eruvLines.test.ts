import { describe, expect, it, vi } from 'vitest'
import { newlyMissing, readEruvMap, savedMap } from './eruvLines'
import { DEFAULT_LINE_COLOR, type EruvLineFile } from './eruvLine'

const NOW = new Date('2026-10-12T11:00:00Z')
const A: EruvLineFile = { lines: [{ name: 'Main', points: [[39.95, -75.19], [39.96, -75.18]] }, { name: 'Old border', points: [[39.95, -75.19], [39.94, -75.18]] }] }
const B: EruvLineFile = { lines: [{ name: 'Main', points: [[39.95, -75.19], [39.97, -75.18]] }, { name: 'Old border', points: [[39.95, -75.19], [39.94, -75.18]] }] }
const geo = (f: EruvLineFile) =>
  JSON.stringify({ type: 'FeatureCollection', features: f.lines.map((l) => ({ type: 'Feature', properties: { name: l.name, ...(l.color && { stroke: l.color }) }, geometry: { type: 'LineString', coordinates: l.points.map(([lat, lng]) => [lng, lat]) } })) })
const serving = (f: EruvLineFile) => vi.fn(async () => new Response(geo(f))) as unknown as typeof fetch
const source = (over = {}) => ({ lineUrl: 'https://example.org/line.geojson', rawLine: A, lineLeaveOut: ['Old border'], lineHidePoints: false, ...over })

describe('readEruvMap: the eruv’s own map, read now', () => {
  it('shown without what was left out; as it was, it saves only the date it was read', async () => {
    const read = await readEruvMap(source(), NOW, serving(A))
    expect(read.map?.lines.map((l) => l.name)).toEqual(['Main'])
    expect(read.save).toEqual({ ok: true, file: null, at: NOW.toISOString() })
    expect(read.missing).toEqual([])
  })
  it('a changed map shows at once, with no one to approve it, and is kept', async () => {
    const read = await readEruvMap(source(), NOW, serving(B))
    expect(read.map?.lines[0].points[1]).toEqual([39.97, -75.18])
    expect(read.save).toEqual({ ok: true, file: B, at: NOW.toISOString() })
  })
  it('a line too pale to see is darker, whether read now or from the last good read; what’s kept is their own', async () => {
    const pale: EruvLineFile = { lines: B.lines.map((l) => ({ ...l, color: '#ccffff' })) }
    const read = await readEruvMap(source(), NOW, serving(pale))
    expect(read.map!.lines.map((l) => l.color)).toEqual([DEFAULT_LINE_COLOR])
    expect((read.save as { file: EruvLineFile }).file.lines.every((l) => l.color === '#ccffff')).toBe(true)
    const down = vi.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch
    expect((await readEruvMap(source({ rawLine: pale }), NOW, down)).map!.lines.map((l) => l.color)).toEqual([DEFAULT_LINE_COLOR])
  })

  it('a map that can’t be read shows the last good read, and says why', async () => {
    const down = vi.fn(async () => new Response('', { status: 404 })) as unknown as typeof fetch
    const read = await readEruvMap(source(), NOW, down)
    expect(read.map?.lines.map((l) => l.name)).toEqual(['Main'])
    expect(read.save).toEqual({ ok: false, error: 'The map answered 404', at: NOW.toISOString() })
    expect(read.missing).toBeNull()
  })
  it('a part left out that the map no longer has is missing: the eruv renamed it, and its replacement shows', async () => {
    const renamed: EruvLineFile = { lines: [A.lines[0], { ...A.lines[1], name: 'Old border (2025)' }] }
    const read = await readEruvMap(source(), NOW, serving(renamed))
    expect(read.missing).toEqual(['Old border'])
    expect(read.map?.lines.map((l) => l.name)).toEqual(['Main', 'Old border (2025)'])
  })
})

// The map file is an address an admin saved: only the public internet is
// read (the health sweep, Nov 20).
describe('readEruvMap: whose file', () => {
  it('by default, an address that isn’t the public internet isn’t read', async () => {
    const sent = vi.fn(async () => new Response(geo(B)))
    vi.stubGlobal('fetch', sent)
    try {
      const read = await readEruvMap(source({ lineUrl: 'http://169.254.169.254/line.geojson' }), NOW)
      expect(read.save).toEqual({ ok: false, error: 'Not a public web address', at: NOW.toISOString() })
      expect(sent).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('newlyMissing: admins hear once', () => {
  it('only what they haven’t been told of', () => {
    expect(newlyMissing(['Old border'], [])).toEqual(['Old border'])
    expect(newlyMissing(['Old border'], ['old border'])).toEqual([])
    expect(newlyMissing(['Old border', 'Line 9'], ['Old border'])).toEqual(['Line 9'])
  })
})

describe('savedMap', () => {
  it('the saved copy, without what was left out', () => {
    expect(savedMap(source(), A)?.lines.map((l) => l.name)).toEqual(['Main'])
  })
  it('nothing saved, nothing shown', () => {
    expect(savedMap(source(), null)).toBeNull()
  })
  // Board G3 (Nov 30).
  it('a visitor’s approved note, as a marker of its own, until the map changes after it', () => {
    const note = { at: [39.95, -75.17] as [number, number], text: 'Wire down at 25th', on: '2026-11-30T10:00:00Z' }
    const shown = savedMap({ ...source(), lineHidePoints: true, lineNotes: [note], lineSince: '2026-11-29T03:00:00Z' }, A)
    expect(shown?.marks).toEqual([{ name: 'From a visitor', at: note.at, note: note.text, said: note.on }])
    expect(savedMap({ ...source(), lineNotes: [note], lineSince: '2026-11-30T11:00:00Z' }, A)?.marks ?? []).not.toContainEqual(expect.objectContaining({ said: note.on }))
    expect(savedMap({ ...source(), lineNotes: [note], lineSince: null }, A)?.marks).toContainEqual(expect.objectContaining({ said: note.on }))
  })
})
