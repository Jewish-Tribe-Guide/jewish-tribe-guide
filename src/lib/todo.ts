import type { EnrichedSubmission, CategorySubmissionPayload, ResourceSubmission } from '@/types'
import type { CategoryConfig } from './categories'
import type { ClassifiedMiss } from './missedSearches'
import { askWordKey } from './askWords'
import type { InboxResponse } from './inbox'
import { diffListing } from './submissionDiff'
import { submissionSource } from './submissionSource'

// To do, the console's front page (the admin redesign's step 2, boards 1
// and 2): everything waiting on a decision in one list. New places and
// changes from the queue, and new feedback. The page and the nav's count
// both count places with todoPlaces, so the two can't disagree.

/** A word the AI suggests teaching the search, from its reading. */
export type TodoWord = { word: string; categoryId: string; field?: string; value?: string; label: string }

/** A search that found nothing, with any words its reading suggests. */
export type TodoSearch = ClassifiedMiss & { words: TodoWord[]; readingKey?: string }

/** A response nobody has handled yet: the form it came in on, its first
 *  words, and when; all it says, and who to reply to. */
export type TodoResponse = {
  id: string
  title: string
  line: string
  createdAt: string
  text?: string[]
  email?: string
  name?: string
  /** Sent with Tell us and read as feedback (tracker 115): Done goes to
   *  /api/admin/sent-posts, not the form responses' route. */
  sent?: true
  photoUrls?: string[]
}

/** A message sent with Tell us that the AI read as feedback, as To do
 *  lists a response: its first words are its name, as board A1 draws. */
export function sentFeedbackSummary(m: { id: string; text: string; photoUrls: string[]; email: string | null; createdAt: string }): TodoResponse {
  const words = m.text.trim()
  const title = !words ? (m.photoUrls.length > 1 ? 'Photos' : 'A photo') : words.length > 80 ? `${words.slice(0, 79).trimEnd()}…` : words
  return {
    id: m.id,
    title,
    line: '',
    createdAt: m.createdAt,
    text: words ? [words] : [],
    ...(m.email ? { email: m.email } : {}),
    sent: true,
    ...(m.photoUrls.length ? { photoUrls: m.photoUrls } : {}),
  }
}

/** A new listing, as opposed to a change to one, a removal or a new
 *  category. */
export function isNewPlace(s: Pick<EnrichedSubmission, 'operation' | 'target_type'>): boolean {
  return s.operation === 'create' && s.target_type === 'listing'
}

export function splitSubmissions(submissions: EnrichedSubmission[]): { newPlaces: EnrichedSubmission[]; changes: EnrichedSubmission[] } {
  return {
    newPlaces: submissions.filter(isNewPlace),
    changes: submissions.filter((s) => !isNewPlace(s)),
  }
}

/** A question the AI read, with the words it suggests teaching. */
export type TodoReading = { key: string; question: string; proposals: TodoWord[]; hits: number; lastUsedAt: string }

/** The searches still waiting: nothing found, or only something close,
 *  and not dismissed. A reading of the same words brings its suggested
 *  words along, so the two lists are one. A reading with words to teach
 *  and no search of its own is a row too; dismissing it forgets the
 *  reading (`readingKey`). */
export function openSearches(searches: ClassifiedMiss[], readings: TodoReading[]): TodoSearch[] {
  const words = new Map(readings.map((r) => [askWordKey(r.question), r.proposals]))
  const known = new Set(searches.map((s) => askWordKey(s.term)))
  const open: TodoSearch[] = searches
    .filter((s) => !s.dismissedAt && s.verdict.kind !== 'found')
    .map((s) => ({ ...s, words: words.get(askWordKey(s.term)) ?? [] }))
  const readOnly: TodoSearch[] = readings
    .filter((r) => r.proposals.length > 0 && !known.has(askWordKey(r.question)))
    .map((r) => ({
      term: r.question,
      count: r.hits,
      lastDay: r.lastUsedAt.slice(0, 10),
      dismissedAt: null,
      askedCategory: r.proposals[0].categoryId,
      verdict: { kind: 'missing' },
      words: r.proposals,
      readingKey: r.key,
    }))
  return [...open, ...readOnly].sort((a, b) => b.count - a.count)
}

/** Those asked more than once: all Reports asks an admin to look at, as one
 *  person's one odd search isn't worth anyone's time (the user, Oct 31). */
export function repeatedSearches(searches: ClassifiedMiss[], readings: TodoReading[]): TodoSearch[] {
  return openSearches(searches, readings).filter((s) => s.count > 1)
}

/** Whether a search can be taught as one word for a category: the search
 *  takes words of up to three. */
export function teachable(term: string): boolean {
  const key = askWordKey(term)
  return key.length > 0 && key.length <= 60 && key.split(' ').length <= 3
}

/** A place Google has no match for and nobody has said why: pick the right
 *  match or say Not on Google, once (the user, Oct 31). It's a decision, so
 *  it's here and not under Watches' Needs fixing. */
/** `at`: when Google was last asked and didn't find it, else when it went
 *  on the site (never matched, never read): the row's date. */
export type TodoUnmatched = { id: string; name: string; category: string; at?: string | null }

export function unmatchedPlaces(places: readonly { id: string; name: string; category: string; matched: boolean; notOnGoogle: unknown; readAt?: string | null; addedAt?: string | null }[]): TodoUnmatched[] {
  return places.filter((p) => !p.matched && !p.notOnGoogle).map(({ id, name, category, readAt, addedAt }) => ({ id, name, category, at: readAt ?? addedAt ?? null }))
}

/** A suggestion's name, as its row shows it. */
export function submissionName(s: EnrichedSubmission): string {
  if (s.target_type === 'category') return (s.payload as CategorySubmissionPayload).label
  return (s.payload as Partial<ResourceSubmission>).name || s.current?.name || 'A listing'
}

/** What a change is to, in a few words: "Hours", "Hours, Phone and 2
 *  more", "Remove it". */
export function changeWhat(s: EnrichedSubmission, category: CategoryConfig | undefined): string {
  if (s.target_type === 'category') return 'New category'
  if (s.operation === 'delete') return 'Remove it'
  if (s.operation === 'create') return 'New place'
  const labels = [
    ...new Set(
      diffListing(s.current, s.payload as unknown as ResourceSubmission, category?.detailFields)
        .filter((r) => r.changed)
        .map((r) => r.label),
    ),
  ]
  if (labels.length === 0) return 'Edit'
  if (labels.length <= 2) return labels.join(', ')
  return `${labels.slice(0, 2).join(', ')} and ${labels.length - 2} more`
}

/** "read last night" within a day and a bit of a nightly read, else "read Nov 20". */
export function readWhen(iso: string, now: number): string {
  return now - Date.parse(iso) < 30 * 60 * 60 * 1000 ? 'read last night' : `read ${shortDay(iso)}`
}

export function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** The line under a suggestion's name: what it changes (changes only),
 *  where it came from, and when. "Hours · their website · Oct 25". */
export function submissionLine(s: EnrichedSubmission, category: CategoryConfig | undefined): string {
  const parts = isNewPlace(s) ? [] : [changeWhat(s, category)]
  parts.push(submissionSource(s).from, shortDay(s.created_at))
  return parts.join(' · ')
}

/** A response as To do lists it: its form's title ("Feedback" for
 *  Feedback), the first thing written in it, cut short, and when; opened,
 *  all it says, and the email to reply to if they left one. */
export function responseSummary(r: InboxResponse, formTitles: Map<string, string>): TodoResponse {
  const title = (r.formId && formTitles.get(r.formId)) || r.requestType
  const text = Object.values(r.data)
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    .map((v) => v.trim())
  const first = text[0] ?? ''
  const line = first.length > 80 ? `${first.slice(0, 79).trimEnd()}…` : first
  const email = r.contact?.email?.trim()
  const name = r.contact?.fullName?.trim()
  return { id: r.id, title, line, createdAt: r.createdAt, text, ...(email ? { email } : {}), ...(name ? { name } : {}) }
}
