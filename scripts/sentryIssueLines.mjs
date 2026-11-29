// How sentry:check prints one Sentry issue (scripts/sentry-check.mjs).
//
// `culprit` is where it happened: for a performance issue (an N+1, a slow
// query) the transaction, the page or request it came from, and for an
// error the function or file. Without it an issue is a title and a count,
// and "which page?" means opening Sentry (Nov 29: the N+1s).

/** The lines for one issue from Sentry's issues list. */
export function issueLines(issue) {
  const seen = issue.count === '1' ? '1 event' : `${issue.count} events`
  const lines = [`  ${issue.shortId}  ${issue.title}`]
  if (issue.culprit) lines.push(`    in ${issue.culprit}`)
  lines.push(`    ${seen} · last seen ${new Date(issue.lastSeen).toLocaleString()}`)
  lines.push(`    ${issue.permalink}`)
  return lines
}

// Why Sentry dropped events, from stats_v2 grouped by outcome and reason.
// "Over the quota" was a guess: the month's quota (usage_exceeded) emails
// the owner at 80% and 100%, but spike protection (smart_rate_limit) and a
// DSN key's own rate limit (key_quota) drop events with no email at all
// (Nov 29: 24 dropped in 3 days and no email; it was the month's error
// quota, used up Nov 13 by the map's CSP reports, and the 100% email goes
// once, when the line is crossed).
const REASONS = {
  error_usage_exceeded: 'the month’s error quota is used up',
  usage_exceeded: 'the month’s quota is used up',
  smart_rate_limit: 'spike protection (a burst of events)',
  key_quota: 'the DSN key’s own rate limit',
  project_quota: 'the project’s own limit',
  org_quota: 'the organization’s limit',
}

/** The lines saying how many events were dropped, why, and on which days;
 *  none when nothing was. */
export function dropLines(stats) {
  const groups = (stats.groups ?? []).filter((g) => g.by.outcome === 'rate_limited')
  const total = groups.reduce((n, g) => n + (g.totals['sum(quantity)'] ?? 0), 0)
  if (total === 0) return []
  const days = stats.intervals ?? []
  const lines = [`  ✗ Sentry dropped ${total} event(s) in the last 3 days.`]
  for (const g of groups) {
    const n = g.totals['sum(quantity)'] ?? 0
    if (!n) continue
    const series = g.series?.['sum(quantity)'] ?? []
    const when = series.map((v, i) => (v ? `${String(days[i] ?? '').slice(5, 10)}: ${v}` : null)).filter(Boolean).join(', ')
    const reason = g.by.reason ?? 'unknown'
    lines.push(`    ${n} because ${REASONS[reason] ?? reason}${when ? ` (${when})` : ''}`)
  }
  lines.push('    Errors sent meanwhile were never recorded, so the list below is not the whole story.')
  return lines
}
