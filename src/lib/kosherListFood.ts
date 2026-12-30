// ── Meat, Dairy or Parve, from a kosher agency's list (Dec 23) ──────────────
// A place's own website almost never says whether it is meat or dairy (8
// of 52 judged places); the agency's list that certifies it nearly always
// does, as a word beside the place ("Dairy", "Chinese Restaurant, Meat",
// "Meat kitchen"). The user, Dec 22: fill it from the list.
//
// The AI that reads the list says which it is; code keeps the answer only
// when the page's own words for that place say the same: the word is in
// what the list calls the place (its kind) or says of it (its notes), and
// those words are on the page near the place's name. A kind that names two
// ("Meat & Dairy caterer") says neither.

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

/** The one of Meat, Dairy and Parve these words say, or '' when they say
 *  none or more than one. */
export function foodTypeIn(words: string): FoodType | '' {
  const said = SAYS.filter(([, re]) => re.test(words)).map(([t]) => t)
  return said.length === 1 ? said[0] : ''
}

/** An answer as the field's choice: "Pareve" is Parve. */
export function asFoodType(answer: unknown): FoodType | '' {
  const a = typeof answer === 'string' ? answer.trim() : ''
  return FOOD_TYPES.find((t) => t.toLowerCase() === a.toLowerCase()) ?? (/^parev?e?$/i.test(a) ? 'Parve' : '')
}

export type ListedFood = { name: string; kind?: string; notes?: string; food_type?: string }

/** What the list says a place is, kept only when the page's own words for
 *  it say so. `why` says what was left out. */
export function listFoodType(place: ListedFood, pageText: string, names: readonly string[] = []): { value: FoodType | ''; from: string; why: string } {
  const said = asFoodType(place.food_type)
  if (!said) return { value: '', from: '', why: '' }
  const under = underItsName(place.name, pageText, names)
  // What the list calls the place speaks first; what it says of it (which
  // can name another kind in passing: "baked goods are parve") only when
  // its kind is silent.
  const kind = place.kind?.trim() ?? ''
  const notes = place.notes?.trim() ?? ''
  const inKind = SAYS.filter(([, re]) => re.test(kind)).map(([t]) => t)
  const from = inKind.length ? kind : notes
  const words = inKind.length ? (inKind.length === 1 ? inKind[0] : '') : foodTypeIn(notes)
  const mixed = inKind.length > 1 || SAYS.filter(([, re]) => re.test(notes)).length > 1
  // Its kind and notes silent, the page's own lines under its name can
  // still say: the cRC's "Meat or Dairy: Meat" is a line of its own, in
  // neither.
  if (!words && !mixed && under.some((block) => foodTypeIn(block) === said)) return { value: said, from: under.find((block) => foodTypeIn(block) === said)!.split('\n').find((l) => foodTypeIn(l) === said)?.trim() ?? '', why: '' }
  if (!words) return { value: '', from: '', why: mixed ? `the list’s words name more than one: “${from}”` : 'the list’s words for it don’t say' }
  if (words !== said) return { value: '', from: '', why: `it said ${said}; the list’s words say ${words}: “${from}”` }
  // Those words, on the page under the place's name.
  const lines = pageText.split('\n').map(squash)
  const name = squash(place.name)
  const word = SAYS.find(([t]) => t === said)![1]
  const raw = pageText.split('\n')
  const near = name ? lines.some((l, i) => l.includes(name) && raw.slice(i, i + NEAR_LINES).some((r) => word.test(r))) : false
  if (!near) return { value: '', from: '', why: `“${from}” isn’t on the page under its name` }
  return { value: said, from, why: '' }
}

/** A place's Meat, Dairy or Parve from its list and its own site: either
 *  alone stands; two that differ say nothing, for a person to settle. */
export function foodTypeFrom(list: FoodType | '', site: FoodType | ''): { value: FoodType | ''; why: string } {
  if (list && site && list !== site) return { value: '', why: `the list says ${list}, its site ${site}` }
  return { value: list || site, why: '' }
}
