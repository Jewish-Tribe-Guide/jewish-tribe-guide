import { describe, expect, it } from 'vitest'
import { joinFound, type FoundRecord } from './joinFound'

const at = (name: string, address: string, lat: number | null = null, lng: number | null = null, placeId?: string): FoundRecord => ({ name, address, lat, lng, placeId })
const names = (rs: FoundRecord[]) => joinFound(rs).map((p) => p.map((r) => r.name).sort()).sort()

describe('joinFound', () => {
  it("joins a directory's bare map point to the street address it stands on", () => {
    expect(names([at('Chabad of Elmtown', '311 Maple Avenue, Elmtown, RI', 41.7391, -71.3185), at('Chabad House of Elmtown-Rivertown', 'Elmtown', 41.7391, -71.3186)])).toHaveLength(1)
  })
  it('gives a bare point to the nearest place, not the first', () => {
    const got = joinFound([at('Elm Hillel', '80 Brown St, Elmtown, RI', 41.8285, -71.4), at('Chabad of College Hill', '14 Olive Street, Elmtown, RI', 41.8291, -71.4), at('Chabad of College Hill House', 'Elmtown', 41.8291, -71.4)])
    expect(got.map((p) => p.length)).toEqual([1, 2])
  })
  it('keeps two shuls a door apart, each with its own address, as two', () => {
    expect(names([at('Congregation Kesser Made-up', '6698 Capitol Hwy, Elmtown, OR', 45.47, -122.7), at('Congregation Ahavath Made-up', '6686 Capitol Hwy, Elmtown, OR', 45.4701, -122.7)])).toHaveLength(2)
  })
  it('joins one address under a name with and without "Congregation"', () => {
    expect(names([at('Shir Madeup', '2420 Sandy Blvd, Elmtown, OR', 45.5, -122.6, 'g1'), at('Congregation Shir Madeup', '2420 Sandy Blvd, Elmtown, OR', 45.5, -122.6)])).toHaveLength(1)
  })
  it('never joins two of Google’s own places, or two miles apart', () => {
    expect(names([at('Beth Madeup', '', 41, -71, 'g1'), at('Beth Madeup', '', 41, -71, 'g2')])).toHaveLength(2)
    expect(names([at('Beth Madeup', '', 41, -71), at('Beth Madeup', '', 41.1, -71)])).toHaveLength(2)
  })
})
