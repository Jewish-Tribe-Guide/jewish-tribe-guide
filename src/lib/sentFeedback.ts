// Which messages sent with Tell us are feedback (tracker 115, board A1).

/** How a read starts the line it leaves for a message that changes
 *  nothing: a question, thanks, a note about the site. */
export const NOT_AN_UPDATE = 'Not an update'

/** A message that is feedback, not a change: everything its read left is
 *  "Not an update" and nothing was filed. To do shows it with Feedback,
 *  not with the posts to sort by hand. Worked out from what's kept, so it
 *  needs no column and sorts messages sent before it too. */
export function isFeedback(m: { left: string[]; submissionIds: string[] }): boolean {
  return m.submissionIds.length === 0 && m.left.length > 0 && m.left.every((l) => l.startsWith(NOT_AN_UPDATE))
}
