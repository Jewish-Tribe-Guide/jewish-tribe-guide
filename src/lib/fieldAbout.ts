import { isHechsherField, isSectionedBikurCholim, pickableOptions, type CategoryField, type FieldType } from './categories'
import { isEmailField } from './contactRead'
import { partnerRule } from './fieldPartners'
import { keptLine } from './fieldSources'

// What a ready-made field is, in a few plain sentences: the first box on its
// screen, before adding it and after (canvas row "Each kind of field", Nov 7).
// The user, Nov 7: a field's screen should feel like a shop listing, so you
// see what you're getting first and what you can change second.
//
// Written paragraphs are drafts, by the field's name and kind, the same
// identity the ready-made list uses (readyMade.ts's fieldId). The user means
// to go through every field and settle these. A field without one is
// described by its kind, from what it really does.

export type FieldAbout = {
  /** Two to four sentences: what it is, what people fill in, what visitors see. */
  about: string
  /** A choice field's choices, as visitors are offered them. */
  choices?: string[]
  /** The parts it comes with (Davening times). */
  comesWith?: string[]
  /** The watches that can keep it up to date, when any can. */
  /** What keeps it up to date, as the rest of a sentence that starts
   *  “Kept up to date by” (the user, Nov 9: part of the paragraph, the
   *  start in bold). */
  watchedBy?: string
}

const norm = (s: string) => s.trim().toLowerCase()
type Named = Pick<CategoryField, 'label' | 'type'> & Partial<Pick<CategoryField, 'key' | 'holds'>>
/** A field's rules go by its name and kind, except a Hechsher field's, which
 *  go by the field whatever a page calls it (tracker 111). */
const idOf = (f: Named) =>
  isHechsherField({ key: f.key ?? '', type: f.type, holds: f.holds }) ? 'select:kosher certification' : `${f.type === 'textarea' ? 'text' : f.type}:${norm(f.label)}`

const WRITTEN: Record<string, string> = {
  'boolean:shabbat friendly': 'Whether a place works over Shabbos: keys, an elevator, a walk to shul. People adding a place answer Yes or No. A place marked Yes says so on its row and its listing.',
  'tags:kosher items available': 'The kosher food a place keeps, item by item. People adding a place type in each item, and can mark one that isn’t always in stock. Rows name a few, and the listing shows them all in a box.',
  'tags:main dishes': 'What a place serves, dish by dish. People adding a place type in each dish, and can mark one that isn’t always on the menu. Rows name a few, and the listing shows them all in a box.',
  'text:delivery details': 'Where a place delivers, and when. People adding a place write it in their own words.',
  'url:join group': 'A button that opens a group’s invite link. People adding a place paste the link. The listing shows a Join group button.',
  'hours:hours': 'When a place is open, day by day. People adding a place set the open and closed times for each day. Rows say “Open until 8 PM” or “Closed now”.',
  'contacts:liaisons': 'Who to call at a place, and what for. People adding a place add each person: a name, what they help with, a phone and an email. The listing shows them in a box.',
  'minyanim:davening times (minyanim)': 'When the minyanim are. People adding a place fill in the usual weekday times, the usual Shabbos times, and this week’s schedule when it’s different. The listing shows each in a box of its own.',
  'image:photo': 'A photo of the place. People adding a place upload one. It shows on the place’s row and at the top of its listing.',
  'select:denomination': 'Which movement a place belongs to. People adding a place pick one, or type another. Rows show it under the name.',
  'select:food type': 'Whether a place is meat, dairy or parve. People adding a place pick one. Rows show it under the name.',
  'text:address': 'Where the place is. People adding a place type the address. It puts the place on the map, and the listing shows Directions.',
  'tel:phone': 'The place’s phone number. People adding a place type it. The listing shows a Call button.',
  // The user, Nov 9: what these are, in their words or close to them.
  'select:kosher store': 'Whether a store is fully kosher, or isn’t but carries some kosher items. Mostly for grocery stores. People adding a store pick one. Rows show it under the name.',
  'select:services': 'What kind of care a place gives: early childhood, or after school. People adding a place pick one. Rows show it under the name.',
  'select:size': 'How big a sukkah is: small, medium or large. People adding a sukkah pick one. Rows show it under the name.',
  'select:store type': 'What kind of food place it is: a restaurant, a bakery, ice cream, catering or a food truck. Scheduled Deliveries is a place from out of town that brings group orders in. People adding a place pick any that fit. Rows show it under the name.',
  'boolean:keilim': 'Whether a mikvah has a keilim mikvah, for toveling dishes and utensils. People adding a mikvah answer Yes or No. A mikvah marked Yes shows it on its row and listing.',
  "boolean:men's tevillah": 'Whether men can use the mikvah. People adding a mikvah answer Yes or No. A mikvah marked Yes shows it on its row and listing.',
  "boolean:women's tevillah": 'Whether women can use the mikvah for tevillah. People adding a mikvah answer Yes or No. A mikvah marked Yes shows it on its row and listing, with its own section for the women’s hours, phone and email.',
  'text:email': 'The place’s email address. People adding a place type it in. The listing shows it.',
  'text:short description': 'A few words about a place, shown under its name on its row. People adding a place write it in, up to 27 letters.',
  'text:women’s email': 'The email for a mikvah’s women’s side, for appointments and questions. People adding a mikvah type it in. The listing shows it in the women’s section.',
  'url:website': 'The place’s own website. People adding a place paste the address. The listing shows a button that opens it.',
}

/** What a ready-made field lets a page change beyond its kind's switches,
 *  and what it doesn't. The user settles these field by field (Nov 8). */
export type FieldRules = {
  /** Its choices are the community's (the user, Nov 9: "some fields have no
   *  edit and some have edit. If you can edit then you can fully edit"):
   *  rename, remove, reorder, add, and Other. Every other ready-made
   *  field's choices are the same everywhere and can't be changed. */
  choicesEditable?: boolean
  /** "Everything here is kosher?" can be turned off and on. */
  asksEverythingKosher?: boolean
}

// Hechshers and eruvim are local (the user, Nov 5). Childcare services
// vary by community too, and nothing reads their values (decided Nov 9).
const RULES: Record<string, FieldRules> = {
  'select:kosher certification': { choicesEditable: true, asksEverythingKosher: true },
  'select:eruv': { choicesEditable: true },
  'select:services': { choicesEditable: true },
}

export const fieldRules = (f: Named): FieldRules => RULES[idOf(f)] ?? {}

/** Paragraphs that follow what a page has switched on. */
const WRITTEN_BY_SETTINGS: Record<string, (f: CategoryField) => string> = {
  'select:kosher certification': (f) =>
    `Which hechsher a place is under. ${kindHow(f)}${f.caveat ? ' They also say whether everything there is kosher. When it isn’t, they say what isn’t, and the listing shows that under the hechsher, wherever it is.' : ''}`,
}

const KIND_LEAD: Record<FieldType, string> = {
  boolean: 'A yes or no.',
  select: 'One of a set of choices.',
  tags: 'A list.',
  text: 'A line of text.',
  textarea: 'Text, as long as it needs to be.',
  url: 'A link.',
  tel: 'A phone number.',
  hours: 'Open and closed times, day by day.',
  image: 'A photo of the place.',
  minyanim: 'When the minyanim are.',
  contacts: 'People to call.',
  number: 'A number.',
  eruvStatus: 'Whether an eruv is up.',
  mapLine: 'An eruv’s boundary, drawn on the map.',
}

/** How people fill it in, and what visitors see, by its kind and settings. */
function kindHow(f: CategoryField): string {
  switch (f.type) {
    case 'boolean':
      return 'People adding a place answer Yes or No.'
    case 'select':
      return `People adding a place pick ${f.multiSelect ? 'any that fit' : 'one'}${f.allowOther ? ', or type another' : ''}.`
    case 'tags':
      return f.showCountInHeader
        ? 'People adding a place type in each one. Rows name a few, and the listing shows them all in a box.'
        : 'People adding a place type in each one.'
    case 'text':
    case 'textarea':
      return f.showInHeader ? 'People adding a place write it in. It shows as a line under the name.' : 'People adding a place write it in their own words.'
    case 'url':
      return `People adding a place paste the link. The listing shows a button${f.linkLabel ? ` that says “${f.linkLabel}”` : ' that opens it'}.`
    case 'tel':
      return 'People adding a place type the number. The listing shows it with the place’s other contacts.'
    case 'hours':
      return 'People adding a place set the open and closed times for each day.'
    case 'image':
      return 'People adding a place upload one.'
    case 'minyanim':
      return 'People adding a place fill in the usual weekday times, the usual Shabbos times, and this week’s schedule.'
    case 'contacts':
      return 'People adding a place add each person: a name, what they help with, a phone and an email.'
    case 'number':
      return 'People adding a place type it in.'
    case 'eruvStatus':
      return 'You give the page that says whether it’s up, or the address its status emails come from. The site reads it from there through the day, and the listing shows it with when it was checked.'
    case 'mapLine':
      return 'You give the link to the eruv’s map. The site reads its outline from there each night and draws it on the map. On a page without addresses, the map shows above the list on phones.'
  }
}

// What keeps a field up to date, and how often (the user, Nov 9: an admin
// should know which fields a watch can look after, and it should be
// "pretty explicit on what it is"). The same jobs Add a place names for
// each row (src/components/admin/addSources.ts), at their real schedules
// (NIGHTLY_JOBS in jobRuns.ts): Google every night, each place's details
// about once a week; the watches every night; the link check on Sundays.
// Each says what a place needs for it (Nov 9: "how do I enable that?").
// The jobs are on for every community unless turned off on Watches; what a
// place needs is set in Places. What a watch is, is the Watches page's
// How watches work (WatchesAbout.tsx), which the field's line links to.
const GOOGLE = 'Google updates it about once a week, for places found on Google.'
const LINK_CHECK = 'A check every Sunday makes sure the link still works.'
const SITE = 'The place’s website is read every night, once its page is added in Places.'
const WATCHED: Record<string, string[]> = {
  'select:kosher certification': ['Keystone-K’s, Mekor Habracha’s and KCL’s lists are read every night.'],
  'url:kosher certification url': ['Keystone-K’s and Mekor Habracha’s lists are read every night. For any other certificate, a check every Sunday makes sure the link still works.'],
  'tags:main dishes': ['Its menu is read every night, once its menu link is added in Places.'],
  'tel:phone': [GOOGLE],
  // A website typed in, nothing else reads: the link check opens it.
  'url:website': [GOOGLE, 'For places not on Google, a check every Sunday makes sure the link still works.'],
}

function sources(f: CategoryField): string[] | undefined {
  const written = WATCHED[idOf(f)]
  if (written) return written
  if (f.type === 'hours') return [GOOGLE, SITE]
  if (f.type === 'minyanim') return ['The shul’s website is read every night, once its page is added in Places.', 'Its emails are read as they come in, once they’re signed up for in Places.']
  if (f.type === 'contacts') return ['Refuah’s page is read every night, for hospitals on Refuah.']
  if (f.type === 'eruvStatus') return ['Its status page is read every 3 hours, and every 15 minutes on Friday afternoon. Its emails are read as they come in.']
  if (f.type === 'mapLine') return ['Its map is read every night, so a change to its line shows up here.']
  // Read off the place's website by the website watch (board H4b): a
  // hotline, and an email or alerts link.
  if (f.type === 'tel' || ((f.type === 'url' || f.type === 'text') && isEmailField(f))) return [SITE]
  if (f.type === 'url') return [LINK_CHECK]
  return undefined
}

/** Where a field is kept current from, as one short line on its row in a
 *  page's Fields (board H4b, Dec 1): by its kind and what reads it, never
 *  the page's name. `google`: the page has addresses, so its places are
 *  found on Google. Shorter than the field screen's sentences, and the same
 *  facts: anything nothing reads is Not checked. */
export const NOT_CHECKED = 'Not checked'
export function keptCurrent(
  f: Pick<CategoryField, 'key' | 'label' | 'type'> & Partial<Pick<CategoryField, 'holds' | 'watchOff'>>,
  page: { google: boolean; reads?: 'times' | 'hours' | null },
): string {
  // Only the sources on for this page are named (board J2). A certificate
  // the lists give still comes with the hechsher, on that field's switches.
  if (idOf(f) === 'url:kosher certification url' && f.watchOff?.includes('links')) return 'From the kosher lists, each night'
  return keptLine(f, page, allOn(f, page), NOT_CHECKED)
}
function allOn(f: Pick<CategoryField, 'key' | 'label' | 'type'> & Partial<Pick<CategoryField, 'holds'>>, { google }: { google: boolean }): string {
  const id = idOf(f)
  const LINK = 'Opened every Sunday to see it still works'
  if (id === 'select:kosher certification') return 'From the kosher lists, each night'
  if (id === 'url:kosher certification url') return 'From the kosher lists; otherwise opened every Sunday'
  if (id === 'tags:main dishes') return 'From its menu, each night'
  if (id === 'url:website') return google ? 'From Google; otherwise opened every Sunday' : LINK
  switch (f.type) {
    case 'eruvStatus':
      return 'From its status page or its emails'
    case 'mapLine':
      return 'From its map, each night'
    case 'minyanim':
      return 'From its schedule page or its emails'
    case 'hours':
      return google ? 'From Google, or its website if Google has none' : 'From its website, each night'
    case 'contacts':
      // The one field's sections are Refuah's kinds (board K3, Dec 1).
      return f.holds !== undefined && isSectionedBikurCholim({ key: f.key, type: f.type, holds: f.holds }) ? 'From Refuah, each night · its sections are Refuah’s' : 'From Refuah, each night'
    case 'tel':
      return 'From its website, each night'
    case 'url':
      return isEmailField(f) ? 'From its website, each night' : LINK
    case 'text':
      return isEmailField(f) ? 'From its website, each night' : NOT_CHECKED
    default:
      return NOT_CHECKED
  }
}

/** A page's own phone: Google's when the place is on it, else its website's. */
export const keptCurrentPhone = ({ google }: { google: boolean }) => (google ? 'From Google, or its website if Google has none' : 'From its website, each night')

/** Whole sentences: who reads it, how often, and what a place needs. */
function watchedBy(f: CategoryField): string | undefined {
  return sources(f)?.join(' ')
}

/** The choices a page starts with: its own (added here) are the page's. */
export function fixedChoices(f: CategoryField): string[] {
  return pickableOptions(f).filter((o) => !o.own).map((o) => o.label)
}

/** `partnerOn`: the field that comes with it (fieldPartners.ts) is on. */
export function fieldAbout(f: CategoryField, { partnerOn = false }: { partnerOn?: boolean } = {}): FieldAbout {
  const about = WRITTEN[idOf(f)] ?? WRITTEN_BY_SETTINGS[idOf(f)]?.(f) ?? `${KIND_LEAD[f.type]} ${kindHow(f)}`
  const watched = watchedBy(f)
  const partner = partnerOn ? partnerRule(f)?.name : undefined
  // A hechsher comes with whether everything there is kosher, and if not,
  // what isn't: two questions the listing shows under the hechsher.
  const caveat = f.type === 'select' && f.caveat ? ['Everything here is kosher?', f.caveat.title?.trim() || 'What isn’t kosher'] : []
  const parts = f.type === 'minyanim' ? ['Usual weekday times', 'Usual Shabbos times', 'This week’s schedule'] : []
  const comesWith = [...parts, ...caveat, ...(partner ? [partner] : [])]
  return {
    about,
    // A list the page can change is shown as that list, under What you can
    // change, so only a locked one is listed here.
    ...(f.type === 'select' && !(f.madeHere || fieldRules(f).choicesEditable) && { choices: [...fixedChoices(f), ...(f.allowOther ? ['Other, typed in'] : [])] }),
    ...(comesWith.length && { comesWith }),
    ...(watched && { watchedBy: watched }),
  }
}

/** A page's basics (Address, Phone, Hours, Website) aren't fields of their
 *  own until added; this is what they are, to describe. */
export function basicField(kind: 'address' | 'phone' | 'hours' | 'website'): CategoryField {
  if (kind === 'address') return { key: 'address', label: 'Address', type: 'text' }
  if (kind === 'phone') return { key: 'phone', label: 'Phone', type: 'tel' }
  if (kind === 'hours') return { key: 'hours', label: 'Hours', type: 'hours' }
  return { key: 'website', label: 'Website', type: 'url' }
}
