import { isHechsherField, type CategoryConfig, type CategoryField } from './categories'
import { isEmailField } from './contactRead'
import type { NightKindId } from './jobRuns'

// What keeps a field current, a row each, with a switch for one page
// (board J1, Dec 1). The sources come from the field's kind and what reads
// it, never the page's name, so Grocery's hechsher and a second city's
// Bakeries get the same rows. A page's setting is kept on its field
// (`watchOff`), as In the filter is: no table, and a ready-made copy
// starts with everything on. Each night's runs leave out a page's places
// for a source switched off there (pageSourceOff); the Watches tab's
// switch still turns a whole watch off for the community, and wins.

export type KosherListId = 'keystone' | 'mekor' | 'kcl'
export const KOSHER_LIST_IDS: readonly KosherListId[] = ['keystone', 'mekor', 'kcl']
const LIST_NAME: Record<KosherListId, string> = { keystone: 'Keystone-K’s list', mekor: 'Mekor Habracha’s list', kcl: 'KCL’s list' }

/** `site`: the place's own page (its schedule, its hours, its phone and
 *  email). `emails`: what it emails in. `map`: an eruv's map. */
export type SourceId = 'google' | 'site' | 'emails' | 'menus' | 'hospitals' | 'eruvs' | 'map' | 'links' | `kosher:${KosherListId}`

/** Every source a field can have, for a page's switches across its fields. */
export const SOURCE_IDS: readonly SourceId[] = ['google', 'site', 'emails', 'menus', 'hospitals', 'eruvs', 'map', 'links', ...KOSHER_LIST_IDS.map((l) => `kosher:${l}` as const)]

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

type Field = Pick<CategoryField, 'key' | 'label' | 'type'> & Partial<Pick<CategoryField, 'holds' | 'watchOff'>>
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
        { id: 'emails', name: 'Its emails', when: 'As they come in', job: 'newsletters', line: 'From its emails' },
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

/** Whether this page reads `f` from `id`. */
export const sourceOn = (f: Pick<CategoryField, 'watchOff'>, id: SourceId) => !f.watchOff?.includes(id)

/** The field's switch for `id`, flipped: the patch to save. */
export function switchSource(f: Pick<CategoryField, 'watchOff'>, id: SourceId, on: boolean): Pick<CategoryField, 'watchOff'> {
  const rest = (f.watchOff ?? []).filter((s) => s !== id)
  const next = on ? rest : [...rest, id]
  return { watchOff: next.length ? next : undefined }
}

/** Whether a page has `id` switched off for its places: every field on it
 *  that the source keeps current has it off. A page none of whose fields
 *  it serves has nothing to switch, so it's on. A page is read whole, so
 *  while one field still wants a source, the page is still read for it
 *  (and the basic Phone, which has no screen, goes with its fields). */
export function pageSourceOff(category: Pick<CategoryConfig, 'detailFields'>, id: SourceId, reads: Page['reads'] = null): boolean {
  const serving = category.detailFields.filter((f) => fieldSources(f, { google: true, reads }).some((s) => s.id === id))
  return serving.length > 0 && serving.every((f) => !sourceOn(f, id))
}

/** A Fields row's line, naming only the sources on for this page (board
 *  J2). `all`: the line when every source is on, which says it best. */
export function keptLine(f: Field, page: Page, all: string, notChecked: string): string {
  const sources = fieldSources(f, page)
  const on = sources.filter((s) => sourceOn(f, s.id))
  if (on.length === sources.length) return all
  if (!on.length) return notChecked
  const lists = on.filter((s) => s.job === 'kosher')
  if (lists.length) {
    const names = lists.map((s) => s.line.replace(/ list$/, ''))
    const and = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
    return `From ${and} ${names.length < 2 ? 'list' : 'lists'}, each night`
  }
  return on.map((s) => s.line).join('; ')
}

export type PageOnWatch = { pageId: string; page: string; fieldKey: string; field: string; line: string }

const COUNT = ['', 'one', 'two', 'three', 'four']

/** A watch's "On these pages" (board J2): each page with a field one of
 *  its nightly jobs reads, the field, and which of its sources are on
 *  there. Found by the field, as the watches themselves are. */
export function pagesOnWatch(categories: readonly Pick<CategoryConfig, 'id' | 'label' | 'detailFields' | 'hasAddress'>[], kinds: readonly NightKindId[]): PageOnWatch[] {
  return categories.flatMap((c) => {
    const page = { google: c.hasAddress !== false, reads: pageReads(c) }
    return c.detailFields.flatMap((f) => {
      const sources = fieldSources(f, page).filter((s) => kinds.includes(s.job))
      if (!sources.length) return []
      const on = sources.filter((s) => sourceOn(f, s.id))
      const lists = sources.every((s) => s.job === 'kosher')
      const line = !on.length
        ? 'Off on this page'
        : on.length === sources.length && sources.length > 1
          ? lists ? `All ${COUNT[sources.length] ?? sources.length} lists` : names(on)
          : lists
            ? `${andList(on.map((s) => s.line.replace(/ list$/, '')))} ${on.length > 1 ? 'lists' : 'list'}`
            : names(on)
      return [{ pageId: c.id, page: c.label, fieldKey: f.key, field: f.label, line }]
    })
  })
}

const names = (on: FieldSource[]) => andList(on.map((s, i) => (i && s.name.startsWith('Its ') ? `its${s.name.slice(3)}` : s.name)))
const andList = (xs: string[]) => (xs.length < 2 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
