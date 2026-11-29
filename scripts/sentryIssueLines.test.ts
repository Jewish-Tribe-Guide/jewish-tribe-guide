import { describe, expect, it } from 'vitest'
import { dropLines, issueLines } from './sentryIssueLines.mjs'

const issue = {
  shortId: 'JAVASCRIPT-NEXTJS-12',
  title: 'N+1 API Call',
  count: '155',
  lastSeen: '2026-11-28T22:46:34Z',
  permalink: 'https://example.sentry.io/issues/1/',
}

describe('issueLines', () => {
  it('says where an issue happened, so "which page?" needs no trip to Sentry', () => {
    const lines = issueLines({ ...issue, culprit: 'GET /api/admin/watches' })
    expect(lines[0]).toBe('  JAVASCRIPT-NEXTJS-12  N+1 API Call')
    expect(lines).toContain('    in GET /api/admin/watches')
    expect(lines.at(-1)).toBe('    https://example.sentry.io/issues/1/')
  })

  it('leaves the line out when Sentry gives no culprit', () => {
    expect(issueLines({ ...issue, culprit: '' }).some((l) => l.startsWith('    in '))).toBe(false)
  })

  it('counts one event in the singular', () => {
    expect(issueLines({ ...issue, count: '1' })[1]).toMatch(/^ {4}1 event · /)
  })
})

describe('dropLines', () => {
  const stats = (groups: unknown[]) => ({ intervals: ['2026-11-26T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-28T00:00:00Z'], groups })
  const group = (outcome: string, reason: string | undefined, series: number[]) => ({
    by: { outcome, reason },
    totals: { 'sum(quantity)': series.reduce((a, b) => a + b, 0) },
    series: { 'sum(quantity)': series },
  })

  it('says why events were dropped and on which days, since only the quota emails anyone', () => {
    const lines = dropLines(stats([group('accepted', undefined, [40, 50, 60]), group('rate_limited', 'error_usage_exceeded', [7, 8, 9]), group('rate_limited', 'smart_rate_limit', [0, 3, 0])]))
    expect(lines[0]).toBe('  ✗ Sentry dropped 27 event(s) in the last 3 days.')
    expect(lines).toContain('    24 because the month’s error quota is used up (11-26: 7, 11-27: 8, 11-28: 9)')
    expect(lines).toContain('    3 because spike protection (a burst of events) (11-27: 3)')
  })

  it('names a reason it doesn’t know as Sentry gives it', () => {
    expect(dropLines(stats([group('rate_limited', 'something_new', [1, 0, 0])]))).toContain('    1 because something_new (11-26: 1)')
  })

  it('says nothing when nothing was dropped', () => {
    expect(dropLines(stats([group('accepted', undefined, [1, 2, 3])]))).toEqual([])
  })
})
