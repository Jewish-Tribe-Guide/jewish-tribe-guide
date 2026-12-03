import { describe, expect, it } from 'vitest'
import type { EnrichedSubmission } from '@/types'
import { SHUL } from '@/test/editorFixtures'
import { editorRows, laterWeeksIn } from '@/lib/editorRows'
import { changeEdit } from './changeEdit'

// The user, Dec 3: the Shtiebel's newsletter filed a week two out (Dec
// 13 – 19), and To do showed the whole listing instead of the week. The
// editor had rows for this week and next only, so the change matched no
// row, and no row meant every row.

const usual = [{ id: 'u', tefillah: 'shacharis', days: ['sun'], time: '8:00am' }]
const thisWeek = { from: '2026-11-29', to: '2026-12-05' }
const weeks = { week: thisWeek, next: { from: '2026-12-06', to: '2026-12-12' } }
const post = (from: string, to: string, on: string, time: string) => ({ id: `p-${from}`, name: `Times for ${from}`, kind: 'week', from, to, mode: 'add', whole: true, postedBy: 'newsletter', minyanim: [{ id: `m-${on}`, tefillah: 'shacharis', on: [on], time }] })

function change(after: unknown[], before: unknown[] = []): EnrichedSubmission {
  const current = { id: 'r', name: 'The Shtiebel', category: 'synagogue', details: { minyanim: usual, minyanim_schedules: before } }
  return { id: 's', operation: 'update', target_type: 'listing', target_id: 'r', current, payload: { name: 'The Shtiebel', category: 'synagogue', details: { minyanim: usual, minyanim_schedules: after } } } as unknown as EnrichedSubmission
}

describe('a change to a week past next week', () => {
  it('opens on that week’s row alone, not the whole listing', () => {
    const got = changeEdit(change([post('2026-12-13', '2026-12-18', '2026-12-13', '9:00am'), post('2026-12-18', '2026-12-19', '2026-12-19', '9:00am')]), SHUL, undefined, weeks)
    expect(got.rows?.map((r) => r.id)).toEqual(['minyans:week:2026-12-13'])
    expect(got.rows?.[0]).toMatchObject({ title: 'Schedule for Dec 13 – Dec 19', week: { from: '2026-12-13', to: '2026-12-19' } })
  })

  it('and the editor it opens in draws the same row', () => {
    const got = changeEdit(change([post('2026-12-13', '2026-12-18', '2026-12-13', '9:00am')]), SHUL, undefined, weeks)
    const ids = got.rows!.map((r) => r.id)
    const drawn = editorRows(SHUL, got.sent.details, { laterWeeks: laterWeeksIn(ids) }).filter((r) => ids.includes(r.id))
    expect(drawn.map((r) => r.week)).toEqual([{ from: '2026-12-13', to: '2026-12-19' }])
  })

  it('a week taken off far ahead has its row too', () => {
    const got = changeEdit(change([], [post('2026-12-20', '2026-12-26', '2026-12-20', '9:00am')]), SHUL, undefined, weeks)
    expect(got.rows?.map((r) => r.id)).toEqual(['minyans:week:2026-12-20'])
  })

  it('this week’s and next week’s keep their own rows, with no extra', () => {
    const got = changeEdit(change([post('2026-12-06', '2026-12-12', '2026-12-07', '9:00am')]), SHUL, undefined, weeks)
    expect(got.rows?.map((r) => r.id)).toEqual(['minyans:next_week'])
  })
})
