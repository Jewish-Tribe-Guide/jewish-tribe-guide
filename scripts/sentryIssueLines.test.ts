import { describe, expect, it } from 'vitest'
import { issueLines } from './sentryIssueLines.mjs'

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
