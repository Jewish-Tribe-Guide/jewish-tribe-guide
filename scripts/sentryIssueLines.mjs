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
