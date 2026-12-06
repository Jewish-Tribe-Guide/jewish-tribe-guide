import { isHechsherField, type CategoryField } from './categories'
import { isEmailField } from './contactRead'
import type { NightKindId } from './jobRuns'

// What keeps a field current, a row each (board J1, Dec 1), under the
// watch that reads it (a field's Watched box). The sources come from the
// field's kind and what reads it, never the page's name, so Grocery's
// hechsher and a second city's Bakeries get the same rows. A source can't
// be switched off for one page (Dec 2: a watch only suggests, so a wrong
// read costs one To do item); the Watches tab's switch turns a whole watch
// off for the community.

export type KosherListId = 'keystone' | 'mekor' | 'kcl'
export const KOSHER_LIST_IDS: readonly KosherListId[] = ['keystone', 'mekor', 'kcl']
const LIST_NAME: Record<KosherListId, string> = { keystone: 'Keystone-K’s list', mekor: 'Mekor Habracha’s list', kcl: 'KCL’s list' }

/** `site`: the place's own page (its schedule, its hours, its phone and
 *  email). `emails`: what it emails in. `map`: an eruv's map. */
export type SourceId = 'google' | 'site' | 'emails' | 'menus' | 'hospitals' | 'eruvs' | 'map' | 'links' | `kosher:${KosherListId}`

export type FieldSource = {
  id: SourceId
  name: string
  /** How often, and what a place needs for it. */
  when: string
  /** The watch on the Watches tab that reads it: off there, it's off here too. */
  job: NightKindId
  /** Its words in a Fields row's line (keptCurrent). */
  line: string
}

type Field = Pick<CategoryField, 'key' | 'label' | 'type'> & Partial<Pick<CategoryField, 'holds'>>
type Page = { google: boolean; reads?: 'times' | 'hours' | null }

/** The watches' names on the Watches tab, as nightKinds.ts's NIGHT_KINDS
 *  has them (that file is server code; fieldSources.test.ts keeps the two
 *  the same). */
export const JOB_NAME: Record<NightKindId, string> = {
  google: 'Google',
  kosher: 'Kosher certification',
  hospitals: 'Hospitals',
  eruvs: 'Eruvs',
  times: 'Minyan times',
  newsletters: 'Shul emails',
  hours: 'Mikvah hours',
  sites: 'Phone, email and hours',
  menus: 'Menus',
  other: 'Other pages',
  links: 'Links',
  events: 'Events',
}

const norm = (s: string) => s.trim().toLowerCase()
const named = (f: Field, label: string, type: CategoryField['type']) => f.type === type && norm(f.label) === label

const LINKS: FieldSource = { id: 'links', name: 'The Sunday link check', when: 'Every Sunday, to see it still opens', job: 'links', line: 'Opened every Sunday to see it still works' }
const GOOGLE: FieldSource = { id: 'google', name: 'Google', when: 'About once a week, for places found on Google', job: 'google', line: 'From Google' }
const SITE = (job: NightKindId): FieldSource => ({ id: 'site', name: 'Its website', when: 'Each night, once its page is added in Places', job, line: 'From its website, each night' })

/** Every source that can keep `f` current on a page, on or off. Empty: nothing reads it. */
export function fieldSources(f: Field, { google, reads = null }: Page): FieldSource[] {
  if (isHechsherField({ key: f.key, type: f.type, holds: f.holds })) {
    return KOSHER_LIST_IDS.map((l) => ({ id: `kosher:${l}` as const, name: LIST_NAME[l], when: 'Each night', job: 'kosher' as const, line: LIST_NAME[l] }))
  }
  // A certificate the lists give comes with the hechsher, on its switches;
  // any other is opened on Sundays.
  if (named(f, 'kosher certification url', 'url')) return [{ ...LINKS, when: 'Every Sunday, for a certificate no kosher list gives' }]
  if (named(f, 'main dishes', 'tags')) return [{ id: 'menus', name: 'Its menu', when: 'Each night, once its menu link is added in Places', job: 'menus', line: 'From its menu, each night' }]
  if (named(f, 'website', 'url')) return google ? [GOOGLE, { ...LINKS, when: 'Every Sunday, for places not on Google' }] : [LINKS]
  switch (f.type) {
    case 'hours':
      return [...(google ? [GOOGLE] : []), SITE(reads === 'hours' ? 'hours' : 'sites')]
    case 'minyanim':
      return [
        { id: 'site', name: 'Its schedule page', when: 'Each night, once it’s added in Places', job: 'times', line: 'From its schedule page' },
        { id: 'emails', name: 'Its emails', when: 'As they come in, once signed up in Places', job: 'newsletters', line: 'From its emails' },
      ]
    case 'contacts':
      return [{ id: 'hospitals', name: 'Refuah', when: 'Each night, for hospitals on Refuah', job: 'hospitals', line: 'From Refuah, each night' }]
    case 'eruvStatus':
      return [
        { id: 'eruvs', name: 'Its status page', when: 'Every 3 hours, and every 15 minutes on Friday afternoon', job: 'eruvs', line: 'From its status page' },
        { id: 'emails', name: 'Its emails', when: 'As they come in', job: 'eruvs', line: 'From its emails' },
      ]
    case 'mapLine':
      return [{ id: 'map', name: 'Its map', when: 'Each night', job: 'eruvs', line: 'From its map, each night' }]
    case 'tel':
      return [SITE('sites')]
    case 'url':
      return isEmailField(f) ? [SITE('sites')] : [LINKS]
    case 'text':
      return isEmailField(f) ? [SITE('sites')] : []
    default:
      return []
  }
}

/** What a page's own website is read for, as pageReadsFor (listingPageWatch.ts,
 *  server only) works it out: a shul's times, a mikvah's named hours, or
 *  neither (the phone, email and hours Google doesn't have). */
export function pageReads(c: { detailFields: readonly CategoryField[] }): 'times' | 'hours' | null {
  if (c.detailFields.some((f) => f.type === 'minyanim')) return 'times'
  return c.detailFields.some((f) => f.type === 'hours' && f.key !== 'hours') ? 'hours' : null
}
