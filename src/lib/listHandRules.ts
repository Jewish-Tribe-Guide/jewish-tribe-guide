import { baseName } from './keystoneWatch'
import type { ListedPlace } from './placeListRead'

// ── The list watch's rules written by hand, all of them, in one place ──────
// (Dec 25; the owner: "it's sectioned off like here are the rules so that
// if we want to try to take out the rules in the future it's not patch
// work".) The watch itself is one path (placeListRun.ts): open the list,
// the AI reads it into rows, code checks the reading against the page,
// each row is matched to the guide (placeListWatch.ts), and a card or a
// date comes of it. That path knows no certifier and no website.
//
// What is here is different in kind: guesses in words, each written
// because of a page someone met. Each is one function with one job, so it
// can be taken out, or handed to the reader with a check, without touching
// the path. Each says what met it and what would replace it. A new one
// goes here, with the same two notes, or not at all.
//
// 1. looksLikeList     is this page a list?             (the count of addresses)
// 2. listedShop        is this row a shop?              (the list's word for it)
// 3. notSomewhereToGo  is this row a place to go?       (maker, bottler, wholesaler)
// 4. ownWords          which words of a name are its own (not "bakery", "grill")
//
// Not here, because they are not guesses: matching by a place's link,
// phone or street number (sameListPlace), and every check of a reading
// against the page's own words.

// ── 1. Is this page a list? ─────────────────────────────────────────────
// Met: the first lists given, all with street addresses; then the Vaad of
// the Five Towns', names and towns with Meat or Dairy (Dec 24).
// Replaced by: the reader saying what a page is, checked (pageIsList.ts,
// Dec 25), which already runs when this says no. This is now only the free
// first look; taking it out costs one AI question a page.

const STREET = /\b\d{1,5}\s+(?:[NSEW]\.?\s+)?[A-Z][A-Za-z.’']+(?:\s+[A-Z][A-Za-z.’']+){0,3}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Pl|Place|Ct|Court|Pike|Hwy|Highway|Pkwy|Parkway)\b\.?/g

/** Whether a page is a list of places and not one place's own site. Two
 *  ways to tell, either enough:
 *  - it gives many street addresses: a restaurant with three branches
 *    gives three, a certifier's list gives dozens;
 *  - it names many places a line each with Meat, Dairy or Parve beside
 *    the name and no street at all (listRows), as the Vaad of the Five
 *    Towns' list does (Dec 24: the Add box took that whole page for one
 *    place). */
export const LIST_ADDRESSES = 8
export const LIST_ROWS = 12
export function looksLikeList(text: string): boolean {
  return listAddresses(text) >= LIST_ADDRESSES || listRows(text) >= LIST_ROWS
}

/** About how many places a list has, before anything reads it. */
export function listPlacesAbout(text: string): number {
  return Math.max(listAddresses(text), listRows(text))
}

/** How many different street addresses a page gives. */
export function listAddresses(text: string): number {
  return new Set([...text.matchAll(STREET)].map((m) => m[0].toLowerCase().replace(/[.\s]+/g, ' ').trim())).size
}

const FOOD_WORD = /\b(?:meat|dairy|parve|pareve|fleishig|milchig)\b/i
const PRICE = /[$€£]\s?\d|\b\d{1,3}\.\d{2}\b/

/** How many different places a page names a line each with what a
 *  certifier says of a place beside it: "Made-up Grill Elmtown Meat
 *  Restaurant". A row is a short line, a name in capitals first, then
 *  Meat, Dairy or Parve as a word of its own. What keeps a restaurant's
 *  own site out: a dish has a price or starts with the word ("Dairy
 *  Entrees"); a sentence is long, ends in a full stop or has the word in
 *  small letters ("our dairy menu"); and its three branches are one name,
 *  counted once. */
export function listRows(text: string): number {
  const names = new Set<string>()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const words = line.split(/\s+/)
    if (words.length < 2 || words.length > 14 || PRICE.test(line) || /[.!?]$/.test(line)) continue
    const at = line.search(FOOD_WORD)
    if (at <= 0) continue
    // Said as a list says it, a word of its own in capitals: "Meat".
    if (!/^[A-Z]/.test(line.slice(at))) continue
    const name = line.slice(0, at).trim()
    if (!/^[A-Z0-9]/.test(name) || name.length < 3) continue
    names.add(name.toLowerCase())
  }
  return names.size
}

// ── 2. Is this row a shop? ──────────────────────────────────────────────
// Met: the Five Towns rehearsal, Dec 24: a certifier's supermarkets and
// butchers filed under Food.
// Replaced by: the reader giving each row its kind of place from a set the
// guide's pages name, checked against the row's own words.

/** The list's own word for a place is a shop's: where food is bought to
 *  take home, not eaten. A shop that is also somewhere to eat ("Restaurant,
 *  Grocery"; a bakery or a bagel shop called a "Market") isn't one. */
const SHOP_WORD = /\b(?:super\s?market|grocery|grocer|mini\s?market|market|butcher|fish(?: store| market)?|meat market)\b/i
const EATING_WORD = /\b(?:restaurant|caf[eé]|pizza|pizzeria|take\s?-?out|deli|bagels?|sushi|grill|bakery|caterer|catering|ice cream)\b/i
export function listedShop(p: Pick<ListedPlace, 'kind' | 'store_type'>): boolean {
  const called = `${p.kind ?? ''} ${p.store_type ?? ''}`
  return SHOP_WORD.test(called) && !EATING_WORD.test(called)
}

// ── 3. Is this row a place to go? ───────────────────────────────────────
// Met: Keystone-K's list, Dec 25: a bottler, a tofu maker and a wholesaler
// among its restaurants. Its page's words don't say which section a row
// is in; its own reader read that from the page's styling.
// Replaced by: the reader saying of each row whether a person goes there,
// judged on the list exam (scripts/exam/listsNight.mts).

/** A list entry that isn't somewhere to go: a maker, a bottler, a
 *  wholesaler. A certifier lists them beside its restaurants; a guide of
 *  places doesn't (Keystone-K's own reader left out "wholesale products, a
 *  tofu maker: not places to go"). By the list's own words for it: its
 *  name, what it is called, and what is said of its certification. */
export function notSomewhereToGo(place: Pick<ListedPlace, 'name' | 'kind' | 'notes'>): boolean {
  const said = `${place.name} ${place.kind ?? ''} ${place.notes ?? ''}`
  // What it makes carries the symbol, not the place: "Tofu bearing a symbol", "Products with symbol only".
  return /\b(manufactur\w*|wholesale\w*|factor(y|ies)|bottl\w*|distribut\w*|industrial|commissar\w*)\b|\b(with|bearing)\s+(a\s+|the\s+|our\s+)?symbol\b/i.test(said)
}

// ── 4. Which words of a name are its own? ───────────────────────────────
// Met: Keystone-K's list, Dec 25: "Roling's Bakery" and "Tasty Twisters
// Bakery" share only "bakery". Used only beside a matching phone, to keep
// a counter inside a shop from being taken for the shop.
// Replaced by: nothing needed once a list's own link for each place is
// kept in the guide: then a phone is never what decides.

/** Words that say what kind of place it is, not which. */
const KIND_WORDS = new Set(['the', 'and', 'kosher', 'cafe', 'bakery', 'grill', 'grille', 'restaurant', 'pizza', 'market', 'deli', 'shop', 'store', 'catering', 'company', 'food', 'foods', 'kitchen', 'factory', 'soft', 'ice', 'water'])
export const ownWords = (name: string) => baseName(name).split(' ').filter((w) => w.length >= 3 && !KIND_WORDS.has(w))
