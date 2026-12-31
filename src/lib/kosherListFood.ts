// ── Meat, Dairy or Parve, from a kosher agency's list (Dec 23) ──────────────
// A place's own website almost never says whether it is meat or dairy (8
// of 52 judged places); the agency's list that certifies it nearly always
// does, as a word beside the place ("Dairy", "Chinese Restaurant, Meat",
// "Meat kitchen"). The user, Dec 22: fill it from the list.
//
// The AI that reads the list says which it is; code keeps the answer only
// when the page's own words for that place say the same: the word is in
// what the list calls the place (its kind) or says of it (its notes), and
// those words are on the page near the place's name. A place can be more
// than one ("Meat & Dairy caterer"): it is given each the list names, when
// the AI and the page's words name the same ones (Dec 30).

export const FOOD_TYPES = ['Meat', 'Dairy', 'Parve'] as const
export type FoodType = (typeof FOOD_TYPES)[number]

const SAYS: readonly (readonly [FoodType, RegExp])[] = [
  // Glatt is said of meat alone (Dec 30: Keystone-K writes "Glatt Kosher"
  // where others write "Meat"; "Deli – Glatt Kosher / Bakery – Pareve" was
  // read as Parve until it counted).
  ['Meat', /\bmeat\b|\bfleish\w*|\bbasari\b|\bglatt\b/i],
  ['Dairy', /\bdairy\b|\bmilch\w*|\bchalavi\b/i],
  ['Parve', /\bpar(?:e)?ve\b|\bparev\b/i],
]
/** How far under a place's name its own words run on a list's page. */
const NEAR_LINES = 25

const squash = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[‘’`']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** A form's label for the field, which names every choice: "Meat or
 *  Dairy: Meat" says Meat. */
const LABEL = /\b(?:meat|dairy|par(?:e)?ve)(?:\s*(?:\/|,|or)\s*(?:meat|dairy|par(?:e)?ve))+\s*:/gi

/** The page's lines under each place the name is written, to the next
 *  listed place's name, twelve lines at most.
 *
 *  And the rest of the name's own line, where a list is a row a place:
 *  the Vaad of the Five Towns writes "Anju Cedarhurst Meat Restaurant" on
 *  one line, with nothing under it. Until Dec 24 only a line that was the
 *  name alone counted, so of that list's 79 places drafted in a rehearsal
 *  none took its Meat, Dairy or Parve from the list, though the list says
 *  it for nearly every one. Not a row that begins with a longer listed
 *  name ("Bagel Boys on Central …" is not Bagel Boys' row). */
function underItsName(name: string, pageText: string, names: readonly string[]): string[] {
  const raw = pageText.split('\n')
  const lines = raw.map(squash)
  const mine = squash(name)
  const others = new Set(names.map(squash).filter((n) => n.length >= 4 && n !== mine))
  const longer = [...others].filter((n) => n.startsWith(`${mine} `))
  const out: string[] = []
  lines.forEach((l, i) => {
    if (mine && l.startsWith(`${mine} `) && !longer.some((n) => l === n || l.startsWith(`${n} `))) out.push(l.slice(mine.length + 1).replace(LABEL, ''))
    if (!mine || l !== mine) return
    const block: string[] = []
    for (let j = i + 1; j < Math.min(lines.length, i + 13); j++) {
      if (others.has(lines[j]) || lines[j] === mine) break
      block.push(raw[j].replace(LABEL, ''))
    }
    if (block.length) out.push(block.join('\n'))
  })
  return out
}

/** Each of Meat, Dairy and Parve these words name, in that order. */
export function foodTypesIn(words: string): FoodType[] {
  return SAYS.filter(([, re]) => re.test(words)).map(([t]) => t)
}

/** An answer as the field's choice: "Pareve" is Parve. */
export function asFoodType(answer: unknown): FoodType | '' {
  const a = typeof answer === 'string' ? answer.trim() : ''
  return FOOD_TYPES.find((t) => t.toLowerCase() === a.toLowerCase()) ?? (/^parev?e?$/i.test(a) ? 'Parve' : '')
}

export type ListedFood = { name: string; kind?: string; notes?: string; food_types?: readonly string[] }

const sameTypes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((t) => b.includes(t))

/** What the list says a place is, each of Meat, Dairy and Parve it names,
 *  kept only when the page's own words for the place name the same ones:
 *  no more and no fewer. A place can be several (a grocery that is "Meat,
 *  Dairy and Pareve"; "Deli – Glatt Kosher / Bakery – Pareve"), and until
 *  Dec 30 such a row said nothing. `why` says what was left out. */
export function listFoodTypes(place: ListedFood, pageText: string, names: readonly string[] = []): { value: FoodType[]; from: string; why: string } {
  const nothing = (why: string) => ({ value: [] as FoodType[], from: '', why })
  const said = FOOD_TYPES.filter((t) => (place.food_types ?? []).some((x) => asFoodType(x) === t))
  if (!said.length) return nothing('')
  const under = underItsName(place.name, pageText, names)
  // What the list calls the place speaks first; what it says of it (which
  // can name another kind in passing: "baked goods are parve") only when
  // its kind is silent.
  const kind = place.kind?.trim() ?? ''
  const notes = place.notes?.trim() ?? ''
  const inKind = foodTypesIn(kind)
  const from = inKind.length ? kind : notes
  const words = inKind.length ? inKind : foodTypesIn(notes)
  // Its kind and notes silent, the page's own lines under its name can
  // still say: the cRC's "Meat or Dairy: Meat" is a line of its own, in
  // neither.
  if (!words.length) {
    const block = under.find((b) => sameTypes(foodTypesIn(b), said))
    if (!block) return nothing('the list’s words for it don’t say')
    return { value: said, from: block.split('\n').find((l) => foodTypesIn(l).length > 0)?.trim() ?? '', why: '' }
  }
  if (!sameTypes(words, said)) return nothing(`it said ${said.join(', ')}; the list’s words say ${words.join(', ')}: “${from}”`)
  // Those words, on the page under the place's name.
  const lines = pageText.split('\n').map(squash)
  const name = squash(place.name)
  const raw = pageText.split('\n')
  const near = (t: FoodType) => {
    const word = SAYS.find(([x]) => x === t)![1]
    return name ? lines.some((l, i) => l.includes(name) && raw.slice(i, i + NEAR_LINES).some((r) => word.test(r))) : false
  }
  if (!said.every(near)) return nothing(`“${from}” isn’t on the page under its name`)
  return { value: said, from, why: '' }
}

/** A place's Meat, Dairy or Parve from its list and its own site: either
 *  alone stands; two that differ say nothing, for a person to settle. */
export function foodTypeFrom(list: FoodType | '', site: FoodType | ''): { value: FoodType | ''; why: string } {
  if (list && site && list !== site) return { value: '', why: `the list says ${list}, its site ${site}` }
  return { value: list || site, why: '' }
}

/** What a list's own page says isn't certified at a place, in the page's
 *  words, or '' when it says nothing of the kind.
 *
 *  A certifier sometimes certifies part of a place: "the bar includes some
 *  non-kosher beverages", "pretzels only", only the beer of a brewery's own
 *  brand. Until Dec 31 the reader was asked and its answer went nowhere, so
 *  a draft carried the certifier and nothing else: Pittsburgh's rehearsal
 *  drafted a brewery as certified whose list says no food served there is.
 *
 *  Kept only as the page writes it: the reader says the place isn't all
 *  under the supervision and copies the words, and those words must be on
 *  the page with the place's name, before the next place the list names. */
export function listCaveat(place: { name: string; all_kosher?: boolean | null; not_kosher_quote?: string }, pageText: string, names: readonly string[] = []): string {
  return place.all_kosher === false ? withItsName(place.name, place.not_kosher_quote, pageText, names) : ''
}

/** The same words where they are on the page but not with the place's
 *  name: a heading over several places ("Caterers that are occasionally
 *  under Vaad supervision by customer's request", Columbus's list, Dec
 *  31), which the check above dropped, so five caterers were drafted as
 *  certified. Whose they are is the reader's say alone, so they are put to
 *  the admin and not written; never dropped. '' when the page doesn't have
 *  them, or listCaveat gave them. */
export function listCaveatToAsk(place: { name: string; all_kosher?: boolean | null; not_kosher_quote?: string }, pageText: string, names: readonly string[] = []): string {
  if (place.all_kosher !== false || listCaveat(place, pageText, names)) return ''
  const quote = place.not_kosher_quote?.replace(/\s+/g, ' ').trim() ?? ''
  return quote && squash(pageText).includes(squash(quote)) ? quote : ''
}

/** The list's own entry for a place, copied from its page: the lines under
 *  its name to the next place's, or the rest of its line. For the admin,
 *  beside the certifier: whatever a list says there ("Renewal on hold. The
 *  linked LOC expired December 31, 2024", Cincinnati's, Dec 31) is one tap
 *  away, whether or not a question of ours asked for it. '' when the page
 *  has nothing under the name. */
export function listEntry(name: string, pageText: string, names: readonly string[] = [], address = ''): string {
  const all = underItsName(name, pageText, names)
  const number = /^\s*(\d+)/.exec(address)?.[1]
  // A chain's branches written alike: the one at this place's number.
  const block = (number && all.find((b) => new RegExp(`\\b${number}\\b`).test(b))) || (all[0] ?? '')
  const said = block.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 1).join(' · ')
  return said.length > ENTRY_LONG ? `${said.slice(0, ENTRY_LONG).replace(/\s+\S*$/, '')}…` : said
}
const ENTRY_LONG = 400

/** The reader's quote, when those words are on the page with the place's
 *  name, before the next place the list names; else ''. */
function withItsName(name: string, said: string | undefined, pageText: string, names: readonly string[]): string {
  const quote = said?.replace(/\s+/g, ' ').trim() ?? ''
  const want = squash(quote)
  const mine = squash(name)
  if (!want || !mine) return ''
  const lines = pageText.split('\n').map(squash)
  const others = new Set(names.map(squash).filter((n) => n.length >= 4 && n !== mine && !n.startsWith(`${mine} `) && !mine.startsWith(`${n} `)))
  const next = (l: string) => [...others].some((n) => l === n || l.startsWith(`${n} `))
  return lines.some((l, i) => {
    if (!l.includes(mine)) return false
    const block = [l]
    for (let j = i + 1; j < Math.min(lines.length, i + NEAR_LINES) && !next(lines[j]); j++) block.push(lines[j])
    return block.join(' ').includes(want)
  })
    ? quote
    : ''
}
