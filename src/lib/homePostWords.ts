import type { CategoryConfig } from './categories'
import { listingRowFacts, listingRowNotes, rowItems } from './listingRow'
import type { DirectoryResource } from '@/types'

// What the home's feed says about a place beyond its name (the user, Dec
// 24: "give a bit of personality to this homepage and give people a
// little more information about these places instead of just names…
// since we actually have some space on a page like this"). All of it the
// guide's own: nothing is written for the feed.
//
// - badges: its hechsher and Meat, Dairy or Parve, as a category page's
//   row has them beside the status.
// - said: its own short words ("Vegan pizzeria").
// - things: what you'd find there, by name: a restaurant's dishes, and a
//   store's items too. A category page's row says only how many items a
//   store has (Dec 12: names got cut off in a row); the feed has the room.
// - caution: a caveat that changes whether to go ("Not everything here is
//   kosher"), which every row shows, and all the more beside a hechsher.

export type PostWords = { badges: string[]; said: string | null; things: string | null; caution: string | null }

export function homePostWords(item: DirectoryResource, category: CategoryConfig, now: Date): PostWords {
  const facts = listingRowFacts(item, category, now, {})
  const notes = listingRowNotes(item, category, now, {})
  const itemsField = category.detailFields.find((f) => f.type === 'tags' && f.showCountInHeader)
  return {
    badges: facts.filter((f) => f.badge).map((f) => f.text),
    said: notes.find((n) => n.kind === 'note')?.text ?? null,
    things: itemsField ? rowItems(item, itemsField.key) : null,
    caution: notes.find((n) => n.kind === 'exception' && n.tone === 'caution')?.text ?? null,
  }
}
