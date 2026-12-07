import type { CategoryField } from './categories'

// A hechsher's questions: whether everything at a place is kosher, if not,
// whether it's drinks or food that isn't certified, and what isn't
// (CategoryField.caveat). Worded as Food asks them live. The user, Nov 8: a
// page turns them on or off, since some communities never have a place
// that's only partly kosher. Drinks or food: the user, Dec 7.

/** The kinds a caveat's choice offers, in the words a row uses. */
export const CAVEAT_KINDS = [
  { value: 'drinks', label: 'Drinks' },
  { value: 'food', label: 'Food' },
]

export function kosherQuestions(flagKey = 'kosherPartial', noteKey = 'kosherNote', kindKey = 'kosherPartialKind'): CategoryField[] {
  return [
    { key: flagKey, label: 'Everything here is kosher', type: 'boolean', renderAs: 'hidden', invertDisplay: true },
    kindQuestion(kindKey, flagKey),
    {
      key: noteKey,
      label: 'What isn’t kosher?',
      type: 'textarea',
      renderAs: 'hidden',
      showIf: { field: flagKey, equals: true },
      placeholder: 'e.g. The dairy menu is certified; the meat counter is not under supervision.',
    },
  ]
}

/** The drinks-or-food question, asked once a place isn't all kosher. */
export function kindQuestion(key = 'kosherPartialKind', flagKey = 'kosherPartial'): CategoryField {
  return { key, label: 'Which isn’t certified?', type: 'select', renderAs: 'hidden', showIf: { field: flagKey, equals: true }, options: CAVEAT_KINDS.map((o) => ({ ...o })) }
}

/** The caveat a hechsher starts with when its questions are turned on. */
export const KOSHER_CAVEAT = { flagField: 'kosherPartial', noteField: 'kosherNote', kindField: 'kosherPartialKind' } as const

/** A caveat's own fields' keys: its yes/no, its kind (when it has one) and
 *  its note. */
export const caveatKeys = (c: { flagField: string; noteField: string; kindField?: string }): string[] => [c.flagField, ...(c.kindField ? [c.kindField] : []), c.noteField]

/** A row's line for a caveat: "Some drinks not certified", from the kind a
 *  person picked; "Some items not certified" when nobody has. Never "not
 *  kosher": the places say "not under supervision", which isn't that. */
export function caveatLine(kindLabel: string | null | undefined): string {
  const kind = kindLabel?.trim().toLowerCase()
  return `Some ${kind || 'items'} not certified`
}
