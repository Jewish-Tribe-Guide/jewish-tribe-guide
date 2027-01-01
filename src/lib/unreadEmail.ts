// ── An email that came and hasn't been read (Jan 1) ─────────────────────────
// An email is read after Resend has been answered, so Resend never sends it
// again. On Dec 31 Mekor Habracha's and the Shtiebel's both came, both reads
// stopped partway, and nothing said so: the night's check called it "No
// newsletter from them since Dec 4". So an email is kept on its sender's
// watch (`lastCheck.unreadEmails`) from before its read starts until it's done
// with. What's still there is read again by a job of its own
// (emailRetryRun.ts), and the night's check says what came and why it
// wasn't read. Pure: the screens use it too.

export type UnreadEmail = {
  messageId: string
  /** Resend's id, to open it again by. Without one it can't be retried. */
  receivedId: string | null
  subject: string
  /** When it was sent. */
  at: string
  tries: number
  /** When its latest read started. */
  triedAt: string
  /** What stopped it; null when it's being read, or was cut off. */
  error: string | null
  /** Its suggestions had begun to be filed: read again, they could be filed
   *  twice, so only a person does. */
  filing?: true
}

/** /api/cron/retry-emails, UTC: vercel.json's schedule, kept the same by a
 *  test (jobRuns.test.ts). */
export const EMAIL_RETRY_CRON = '20 * * * *'

export const MAX_EMAIL_TRIES = 4

/** A read is stopped here, inside the routes' 300 seconds, so that what
 *  stopped it is written down rather than cut off with it. */
export const EMAIL_READ_LIMIT_MS = 240_000

/** Past this a read that hasn't ended was cut off: the routes' limit is 5
 *  minutes. */
const SURELY_OVER_MS = 10 * 60_000

/** How many a sender keeps: a shul sends two or three a week. */
const KEPT = 6

type Email = { messageId: string; receivedId?: string | null; subject: string; date: string | null }

/** With `email` marked as being read now. */
export function startedReading(list: readonly UnreadEmail[] | undefined, email: Email, now: string): UnreadEmail[] {
  const before = list?.find((u) => u.messageId === email.messageId)
  const entry: UnreadEmail = {
    messageId: email.messageId,
    receivedId: email.receivedId ?? before?.receivedId ?? null,
    subject: email.subject.slice(0, 200),
    at: email.date ?? before?.at ?? now,
    tries: (before?.tries ?? 0) + 1,
    triedAt: now,
    error: null,
  }
  return [...(list ?? []).filter((u) => u.messageId !== email.messageId), entry].sort((a, b) => a.at.localeCompare(b.at)).slice(-KEPT)
}

/** With `email` done with. One that had run out of tries goes too once a
 *  newer one is read. */
export function doneReading(list: readonly UnreadEmail[] | undefined, email: Email): UnreadEmail[] {
  return (list ?? []).filter((u) => u.messageId !== email.messageId && !(isStuck(u) && email.date && u.at < email.date))
}

export function changedUnread(list: readonly UnreadEmail[] | undefined, messageId: string, patch: Partial<Pick<UnreadEmail, 'error' | 'filing'>>): UnreadEmail[] {
  return (list ?? []).map((u) => (u.messageId === messageId ? { ...u, ...patch } : u))
}

/** No try of the job's is left for it: a person's Read now is. */
export const isStuck = (u: UnreadEmail) => !u.receivedId || !!u.filing || u.tries >= MAX_EMAIL_TRIES

const isOver = (u: UnreadEmail, now: number) => u.error !== null || now - Date.parse(u.triedAt) > SURELY_OVER_MS

/** Those to read again now, oldest first. */
export function dueAgain(list: readonly UnreadEmail[] | undefined, now: number): UnreadEmail[] {
  return (list ?? []).filter((u) => !isStuck(u) && isOver(u, now))
}

/** The night's check: what came and wasn't read, newest first; null when
 *  there's none, or the only one is being read now. */
export function unreadError(list: readonly UnreadEmail[] | undefined, now: number): string | null {
  const u = (list ?? []).filter((x) => isOver(x, now)).at(-1)
  if (!u) return null
  const day = new Date(u.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return `An email came ${day} but wasn’t read: ${u.error ?? 'the read stopped partway'}`
}
