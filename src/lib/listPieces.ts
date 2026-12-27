// ── A long list, read a piece at a time (Dec 22) ────────────────────────────
// A kosher agency's list can run longer than one reading holds, so it is cut
// into pieces at line ends. Cut bare, each piece forgets what came before:
// a heading the places sit under ("No longer certified", "Dairy") is in the
// piece before, so the places after the cut lose it, and a place whose lines
// straddle the cut is read twice, half each time. So each piece after the
// first is given the heading in force where it starts (as the reading of
// the piece before reported it) and the last lines of that piece again.

import { streetNumber, streetOf } from './placeMatch'

export type ListPiece = {
  text: string
  /** The last lines of the piece before, to read across the cut. */
  before: string
}

/** How many of the last lines of a piece the next one is shown again. */
export const LINES_AGAIN = 12

/** The page's words in pieces, cut at line ends, small enough that a
 *  reading of one comes back whole. */
export function listPieces(text: string, size = 24_000, again = LINES_AGAIN): ListPiece[] {
  const out: ListPiece[] = []
  let cur: string[] = []
  let length = 0
  let before = ''
  const close = () => {
    if (!cur.join('').trim()) return
    out.push({ text: cur.join('\n') + '\n', before })
    before = cur.filter((l) => l.trim()).slice(-again).join('\n')
    cur = []
    length = 0
  }
  for (const line of text.split('\n')) {
    if (length + line.length > size && cur.length) close()
    cur.push(line)
    length += line.length + 1
  }
  close()
  return out
}

/** What the reader is told about a piece that isn't the first, ahead of
 *  its words. Empty for the first piece. */
export function pieceIntro(piece: ListPiece, headingBefore: string | null | undefined): string {
  if (!piece.before) return ''
  const heading = headingBefore?.trim()
  return [
    heading
      ? `This part starts under the heading the part before ended under: “${heading}”. The places before this part’s first heading of that kind sit under it.`
      : 'The part before ended under no heading.',
    'The part before ended with these lines, already read. They are here only so a place whose lines are cut in two can be read whole: list such a place once, whole; never list again a place whose lines are all above.',
    piece.before,
    '— this part starts here —',
  ].join('\n')
}

type Read = { name: string; address?: string; city?: string }
const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

/** The pieces' places as one list. A place cut in two by a piece's end is
 *  read there without its address and again, whole, at the start of the
 *  next: the whole one is kept. Then one place is one name at one address. */
export function joinPieces<T extends Read>(pieces: readonly (readonly T[])[]): T[] {
  const kept: T[][] = pieces.map((p) => [...p])
  for (let i = 0; i + 1 < kept.length; i++) {
    const head = kept[i + 1].slice(0, 3)
    kept[i] = kept[i].filter((p, at) => {
      if (at < kept[i].length - 2 || bare(p.address ?? '')) return true
      return !head.some((q) => bare(q.name) === bare(p.name) && bare(q.address ?? ''))
    })
  }
  // A page can show every place twice, its address written two ways (IKC's
  // grid and its table: "…, United States" and "…, Stati Uniti"), so one
  // place is one name at one street number on one street; with no street
  // number, one name with one address as written.
  const seen = new Set<string>()
  return kept.flat().filter((p) => {
    const number = streetNumber(p.address ?? '')
    const k = number ? `${bare(p.name)}|${number}|${streetOf(p.address ?? '') ?? ''}` : `${bare(p.name)}|${bare(p.address ?? '')}|${bare(p.city ?? '')}`
    return seen.has(k) ? false : (seen.add(k), true)
  })
}

/** Whether a reading can stand for the whole list: every piece came back,
 *  and the count agrees with the page's own when it gives one. A reading
 *  that can't is never used to say a place has left the list. */
export function readWhole(read: { piecesFailed: number; places: number; statedCount?: number | null; /** Rows read, before one place listed twice is counted once. */ rows?: number }): { whole: boolean; why: string | null } {
  if (read.piecesFailed) return { whole: false, why: `${read.piecesFailed} part${read.piecesFailed === 1 ? '' : 's'} of the list couldn’t be read` }
  // A page counts its rows, and may list one place twice, under two kinds:
  // its count agrees with the rows read, not with the places (Washington's
  // directory says 46 and has 44 places, Dec 26; it was never whole, so
  // nothing could ever be said to have left it).
  if (read.statedCount && read.statedCount !== read.places && read.statedCount !== read.rows) return { whole: false, why: `the page says ${read.statedCount} places, and ${read.places} were read` }
  return { whole: true, why: null }
}

/** Whether a place a list names serves only its own people, so isn't a
 *  listing: the AI's answer, unless the list's own word for the place is a
 *  shop's. The Five Towns' list calls its kosher supermarkets
 *  "Supermarket", and the AI left all six out as kitchens for their own
 *  people, the instruction notwithstanding (Dec 22). A wholesale,
 *  industrial or manufacturing place stays out whatever else it is called. */
const SHOP = /\b(?:super\s?market|grocery|grocer|mini\s?market|market|butcher|fish store|restaurant|pizza|pizzeria|caf[eé]|take\s?-?out|deli|bagels?|sushi|ice cream)\b/i
const NOT_FOR_VISITORS = /\b(?:wholesale(?:r)?|industrial|manufactur\w*|factory|commissary|food program)\b/i
export function ownPeopleOnly(p: { own_people_only?: boolean | null; kind?: string | null; store_type?: string | null }): boolean {
  if (p.own_people_only !== true) return false
  const called = `${p.kind ?? ''} ${p.store_type ?? ''}`
  return !(SHOP.test(called) && !NOT_FOR_VISITORS.test(called))
}

