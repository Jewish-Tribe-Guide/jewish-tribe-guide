import { describe, expect, it } from 'vitest'
import { PLACE_LIST_CREATOR as SCRIPTS, planMove } from './move-list-to-one-reader.mjs'
import { PLACE_LIST_CREATOR } from '../src/lib/placeListWatch'

// Moving a certifier's list to the one list reader is one row (docs/design.md).
describe('move-list-to-one-reader', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: 'w1', kind: 'keystone_list', url: 'https://vaad.example/list/', label: 'Made-up Vaad’s list', active: true, created_by: 'migration 070', resource_id: null, ...over })

  it('marks the row as the app marks a list an admin gave', () => {
    expect(SCRIPTS).toBe(PLACE_LIST_CREATOR)
  })

  it('names it for its certifier, on the one reader, to be read again; found however its address is written', () => {
    expect(planMove([row(), row({ id: 'w2', url: 'https://other.example/' })], 'http://www.vaad.example/list', 'Made-up Vaad')).toEqual({ id: 'w1', set: { kind: 'website', created_by: PLACE_LIST_CREATOR, label: 'Made-up Vaad', page_hash: null } })
  })

  it('changes nothing that has moved already, and refuses what it can’t be sure of', () => {
    expect(planMove([row({ kind: 'website', created_by: PLACE_LIST_CREATOR, label: 'Made-up Vaad' })], 'https://vaad.example/list/', 'Made-up Vaad')).toEqual({ done: true })
    expect(planMove([row()], 'https://nowhere.example/', 'Made-up Vaad')).toEqual({ error: 'No source at that address.' })
    expect(planMove([row(), row({ id: 'w2' })], 'https://vaad.example/list/', 'Made-up Vaad')).toEqual({ error: '2 sources at that address: not guessed.' })
    expect(planMove([row({ active: false })], 'https://vaad.example/list/', 'Made-up Vaad')).toEqual({ error: 'That source is switched off.' })
    expect(planMove([row({ resource_id: 'place-1' })], 'https://vaad.example/list/', 'Made-up Vaad')).toEqual({ error: 'That source is a place’s own, not a list.' })
  })
})
