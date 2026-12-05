import { describe, expect, it } from 'vitest'
import type { DirectoryResource } from '@/types'
import { makeCategory } from '@/test/providerFixtures'
import { FOOD, GROCERY, HOSPITAL, MIKVAH, SHUL } from '@/test/editorFixtures'
import { timeText } from './minyanText'
import type { Minyan } from './davening'
import { ERUV_PAGE_START } from '@/test/eruvPageFixture'
import { withEventsField } from './events'
import { sectionFlags, editorRows, opensInPlace, rowChanged, rowIsEmpty, rowSummary, type EditorValues } from './editorRows'

const titles = (rows: ReturnType<typeof editorRows>) => rows.map((r) => r.title)
const keys = (rows: ReturnType<typeof editorRows>, id: string) => rows.find((r) => r.id === id)!.fields.map((f) => f.key)
const values = (details: Record<string, unknown>, core: Partial<EditorValues> = {}): EditorValues => ({ name: 'A place', address: '', phone: '', details, ...core })

describe('the whole-listing editor’s rows', () => {
  it('Food: the listing’s order, the kosher facts together, the dishes as the main thing', () => {
    const rows = editorRows(FOOD, {})
    expect(titles(rows)).toEqual(['Name', 'Store type and delivery', 'Kosher', 'Main dishes', 'Address, phone and website', 'Hours', 'About'])
    expect(keys(rows, 'name')).toEqual(['photo', 's'])
    // The certificate's link right under the hechsher, not with the website.
    expect(keys(rows, 'facts')).toEqual(['t', 'kosherCert', 'k', 'kosherPartial', 'kosherNote'])
    expect(keys(rows, 'contact')).toEqual(['website'])
    expect(keys(rows, 'about')).toEqual(['googleDescription'])
  })

  // The user, Oct 20: adding a place with scheduled deliveries, there was
  // no telling where its WhatsApp group went. Picking "Scheduled
  // Deliveries" showed it in the contact row, two rows away.
  it('what a choice brings up is in the same row as the choice, named for both', () => {
    const rows = editorRows(FOOD, { foodType: 'Scheduled Deliveries' })
    expect(keys(rows, 'kind')).toEqual(['foodType', 'delivery_whatsapp_group', 'delivery_details'])
    expect(rows.find((r) => r.id === 'kind')!.title).toBe('Store type and delivery')
    expect(keys(rows, 'contact')).toEqual(['website'])
    // With nothing it brings up, the row keeps the field's own name.
    const plain = { ...FOOD, detailFields: FOOD.detailFields.filter((f) => !f.showIf || f.showIf.field !== 'foodType') }
    expect(editorRows(plain, {}).find((r) => r.id === 'kind')!.title).toBe('Store Type')
  })

  it('a certificate link stays with the website where there’s no hechsher to put it under', () => {
    const noHechsher = { ...FOOD, detailFields: FOOD.detailFields.filter((f) => !f.caveat) }
    expect(keys(editorRows(noHechsher, {}), 'contact')).toEqual(['website', 'k'])
  })

  it('a hidden field that isn’t a hechsher’s caveat isn’t offered: the listing never shows it', () => {
    const all = editorRows(FOOD, {}).flatMap((r) => r.fields.map((f) => f.key))
    expect(all).not.toContain('secret')
  })

  it('Grocery: the same rows, with its items where Food has dishes', () => {
    expect(titles(editorRows(GROCERY, {}))).toEqual(['Name', 'Kosher Store', 'Kosher items available', 'Address, phone and website', 'Hours'])
  })

  it('a mikvah: a row per section that’s on, its hours in it, and no hours row of its own', () => {
    const rows = editorRows(MIKVAH, { womenTevillah: true })
    expect(titles(rows)).toEqual(['Name', 'What’s here', 'Women’s', 'Address, phone, website and email'])
    expect(keys(rows, 'audience:womenTevillah')).toEqual(['women_s_hours', 'women_s_phone', 'women_s_notes'])
    expect(titles(editorRows(MIKVAH, { womenTevillah: true, menTevillah: true }))).toContain('Men’s')
  })

  it('being added: every section is offered, off till something’s written in it (AddMikvah12)', () => {
    const rows = editorRows(MIKVAH, {}, { allSections: true })
    expect(titles(rows)).toEqual(expect.arrayContaining(['Women’s', 'Men’s']))
    expect(titles(rows)).not.toContain('What’s here')
    expect(titles(rows)).not.toContain('Women’s Tevillah')
    expect(sectionFlags(MIKVAH, {})).toEqual({ womenTevillah: false, menTevillah: false })
    expect(sectionFlags(MIKVAH, { women_s_notes: 'By appointment' })).toEqual({ womenTevillah: true, menTevillah: false })
    expect(sectionFlags(MIKVAH, { men_s_hours: { mon: { open: '20:00', close: '21:00' } } })).toEqual({ womenTevillah: false, menTevillah: true })
  })

  // No Yom Tov and special schedules row (the user, Oct 11): a shul
  // doesn't have those ahead of time.
  it('a shul: its denomination, then its usual times as the listing’s two boxes, and no schedules row', () => {
    const rows = editorRows(SHUL, {})
    expect(titles(rows)).toEqual(['Name', 'Denomination', 'Usual weekday times', 'Usual Shabbos times', 'Address, phone and website'])
    expect(rows.filter((r) => r.kind === 'minyans').map((r) => r.box)).toEqual(['weekday', 'shabbos'])
  })

  // The user, Nov 10: "our boxes on our listing is not always the same as
  // our boxes on adding/editing". Editing follows the listing; admins
  // arrange it.
  it('follows the listing’s boxes: their order, their names, the phone where it was put', () => {
    const parts = { boxes: [{ title: 'Call us', fields: ['@phone', 'website'] }], order: ['items', 'box', 'about', 'contact'] }
    const rows = editorRows({ ...FOOD, listingParts: parts }, {})
    expect(titles(rows)).toEqual(['Name', 'Store type and delivery', 'Kosher', 'Main dishes', 'Call us', 'About', 'Address', 'Hours'])
    const call = rows.find((r) => r.id === 'box:Call us')!
    const contact = rows.find((r) => r.id === 'contact')!
    expect([call.kind, call.basics, keys(rows, 'box:Call us')]).toEqual(['contact', ['phone'], ['website']])
    expect(contact.basics).toEqual(['address'])
    // Each says, is empty with and is changed by its own one.
    const v = values({}, { address: '1 Main St, Philadelphia', phone: '(215) 555-0100' })
    expect(rowSummary(call, v, timeText)).toBe('(215) 555-0100')
    expect(rowSummary(contact, v, timeText)).toBe('1 Main St')
    expect(rowIsEmpty(contact, values({}, { phone: '(215) 555-0100' }))).toBe(true)
    const item = { name: 'A place', address: '1 Main St, Philadelphia', phone: '(215) 555-0199' } as DirectoryResource
    expect([rowChanged(call, item, v), rowChanged(contact, item, v)]).toEqual([true, false])
  })

  // The rule (Oct 11): a week of hours is a row of its own right after its
  // box, wherever the box is. Until Nov 23 only Contact's were; in an
  // admin's own box they were edited inside that box's row.
  it('hours in an admin’s own box have their own row, right after that box', () => {
    const shop = {
      ...HOSPITAL,
      listingParts: { ...(HOSPITAL.listingParts ?? {}), boxes: [{ title: 'Gift shop', fields: ['shop_hours', 'shop_note'] }, { title: 'Pharmacy', fields: ['rx_hours'] }] },
      detailFields: [
        ...HOSPITAL.detailFields,
        { key: 'shop_hours', type: 'hours' as const, label: 'Shop hours', renderAs: 'row' as const },
        { key: 'shop_note', type: 'text' as const, label: 'Note', renderAs: 'row' as const },
        { key: 'rx_hours', type: 'hours' as const, label: 'Pharmacy hours', renderAs: 'row' as const },
      ],
    }
    const rows = editorRows(shop, {})
    const at = (title: string) => titles(rows).indexOf(title)
    expect(keys(rows, 'box:Gift shop')).toEqual(['shop_note'])
    expect(at('Shop hours')).toBe(at('Gift shop') + 1)
    // A box of just a week of hours is that week's row, by the box's name.
    expect(rows.find((r) => r.title === 'Pharmacy')!.fields.map((f) => f.key)).toEqual(['rx_hours'])
    expect(rows.filter((r) => r.fields.some((f) => f.type === 'hours')).every(opensInPlace)).toBe(true)
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
  })

  it('a hospital: the admin’s boxes in order, Shabbos where the admin put it', () => {
    expect(titles(editorRows(HOSPITAL, {}))).toEqual(['Name', 'Who to call', 'Kosher food', 'This Shabbos', 'Rides', 'Address, phone, website and links', 'Hours'])
    expect(keys(editorRows(HOSPITAL, {}), 'box:Kosher food')).toEqual(['pantry', 'food_packages'])
  })
})

describe('where a row opens', () => {
  const inPlace = (rows: ReturnType<typeof editorRows>) => rows.filter(opensInPlace).map((r) => r.id)
  // Hours alone open in place too (the user, Oct 11).
  it('Food: a few inputs, and the hours, open where they are; the dishes are a list, on their own screen', () => {
    expect(inPlace(editorRows(FOOD, {}))).toEqual(['name', 'kind', 'facts', 'contact', 'hours', 'about'])
  })
  it('a shul’s times, a mikvah’s sections (hours beside a note) and a hospital’s people are their own screens', () => {
    const shul = editorRows(SHUL, {})
    expect(shul.filter((r) => r.kind === 'minyans').some(opensInPlace)).toBe(false)
    const mikvah = editorRows(MIKVAH, Object.fromEntries(MIKVAH.detailFields.filter((f) => f.type === 'boolean').map((f) => [f.key, true])))
    expect(mikvah.filter((r) => r.kind === 'audience').length).toBeGreaterThan(0)
    expect(mikvah.filter((r) => r.kind === 'audience').some(opensInPlace)).toBe(false)
    const people = editorRows(HOSPITAL, {}).filter((r) => r.fields.some((f) => f.type === 'contacts'))
    expect(people.length).toBeGreaterThan(0)
    expect(people.some(opensInPlace)).toBe(false)
  })
})

describe('what a row says', () => {
  const facts = editorRows(FOOD, {}).find((r) => r.id === 'facts')!
  it('the facts in the listing’s words', () => {
    expect(rowSummary(facts, values({ t: ['Dairy'], kosherCert: 'IKC' }), timeText)).toBe('Dairy · IKC · Everything here is kosher')
  })
  it('a place where not everything is kosher says so, with what isn’t', () => {
    expect(rowSummary(facts, values({ kosherCert: 'IKC', kosherPartial: true, kosherNote: 'The meat counter' }), timeText)).toBe('IKC · Everything here is kosher: No · The meat counter')
  })
  it('the contact row: the street, the phone, the site by name', () => {
    const contact = editorRows(FOOD, {}).find((r) => r.id === 'contact')!
    expect(rowSummary(contact, values({ website: 'https://www.shopsweetbox.com/' }, { address: '339 S 13th St, Philadelphia, PA', phone: '(267) 975-1711' }), timeText)).toBe(
      '339 S 13th St · (267) 975-1711 · shopsweetbox.com',
    )
  })
  it('the certificate link by what it is, not a file’s address', () => {
    expect(rowSummary(facts, values({ kosherCert: 'IKC', k: 'https://x1.blob.vercel-storage.com/cert.pdf' }), timeText)).toBe('IKC · Certification · Everything here is kosher')
  })
  // Board H6 (Dec 1): any other link by where it goes, not its field's name.
  it('a link by its site', () => {
    const alerts = { id: 'field:alerts', title: 'Email alerts', kind: 'fields' as const, fields: [{ key: 'alerts', label: 'Email alerts', type: 'url' as const }] }
    expect(rowSummary(alerts, values({ alerts: 'https://groups.google.com/g/riverdale-eruv' }), timeText)).toBe('groups.google.com')
  })
  it('hours as a short line', () => {
    const hours = editorRows(FOOD, {}).find((r) => r.id === 'hours')!
    const week = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '09:00', close: '19:00' }]))
    expect(rowSummary(hours, values({ hours: week }), timeText)).toBe('Sun–Sat 9 AM–7 PM')
  })
  it('a shul’s box: its minyanim', () => {
    const shabbos = editorRows(SHUL, {}).find((r) => r.id === 'minyans:shabbos')!
    const minyanim: Minyan[] = [
      { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
      { id: 'b', tefillah: 'shacharis', days: ['mon'], time: '7:15am' },
    ]
    expect(rowSummary(shabbos, values({ minyanim }), timeText)).toBe('Shacharis 9 AM')
  })
  // Chabad of the Main Line's read "Shacharis 8 AM · Shacharis 7 AM ·
  // Shacharis 6:45 AM", the order they were saved in (Nov 18 review).
  it('a shul’s weekday times by tefillah, as the listing’s columns go, then by time', () => {
    const weekday = editorRows(SHUL, {}).find((r) => r.id === 'minyans:weekday')!
    const minyanim: Minyan[] = [
      { id: 'm', tefillah: 'maariv', days: ['mon'], time: '8:00pm' },
      { id: 'a', tefillah: 'shacharis', days: ['sun'], time: '8:00am' },
      { id: 'r', tefillah: 'mincha_maariv', days: ['mon'], time: '10 min before sunset', anchor: 'sunset', offsetMinutes: -10 },
      { id: 'b', tefillah: 'shacharis', days: ['mon', 'tue'], time: '7:00am' },
      { id: 'c', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
      { id: 'n', tefillah: 'mincha', days: ['mon'], time: '1:30pm' },
    ]
    expect(rowSummary(weekday, values({ minyanim }), timeText).split(' · ')).toEqual([
      'Shacharis 6:45 AM',
      'Shacharis 7 AM',
      'Shacharis 8 AM',
      'Mincha 1:30 PM',
      'Mincha & Maariv 10 min before sunset',
      'Maariv 8 PM',
    ])
  })
  it('a shul’s Shabbos times in the order of Shabbos', () => {
    const shabbos = editorRows(SHUL, {}).find((r) => r.id === 'minyans:shabbos')!
    const minyanim: Minyan[] = [
      { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
      { id: 'b', tefillah: 'mincha', days: ['sat'], time: '6:30pm' },
      { id: 'c', tefillah: 'mincha', days: ['fri'], time: '7:00pm' },
      { id: 'd', tefillah: 'shacharis', days: ['sat'], time: '7:30am' },
    ]
    expect(rowSummary(shabbos, values({ minyanim }), timeText).split(' · ')).toEqual(['Mincha 7 PM', 'Shacharis 7:30 AM', 'Shacharis 9 AM', 'Mincha 6:30 PM'])
  })
  it('items: how many, and the first few', () => {
    const items = editorRows(GROCERY, {}).find((r) => r.id === 'items')!
    expect(rowSummary(items, values({ m: ['Challah', 'Wine'], m_sometimes: ['Steak'] }), timeText)).toBe('3 · Challah, Wine, Steak')
  })
})

describe('empty rows and changed rows', () => {
  const rows = editorRows(FOOD, {})
  const row = (id: string) => rows.find((r) => r.id === id)!
  const item = { id: '1', category: 'restaurant', name: 'Sweet Box', address: '339 S 13th St', phone: '(267) 975-1711', anchorId: 'all', distance: 0, kosherCert: 'IKC', hours: { mon: { open: '09:00', close: '19:00' } } } as unknown as DirectoryResource
  const same = (): EditorValues => ({ name: item.name, address: item.address!, phone: item.phone!, details: { kosherCert: 'IKC', hours: item.hours } })

  it('a row with nothing in it is empty; a yes/no that reads “Yes” when off doesn’t fill one', () => {
    expect(rowIsEmpty(row('about'), same())).toBe(true)
    expect(rowIsEmpty(row('facts'), same())).toBe(false)
    expect(rowIsEmpty(row('facts'), values({ kosherPartial: false }))).toBe(true)
    expect(rowIsEmpty(row('name'), values({}))).toBe(false)
  })

  it('nothing changed, nothing marked', () => {
    expect(rows.filter((r) => rowChanged(r, item, same()))).toEqual([])
  })

  it('a new address picked from Google marks every row it changed, not only the one opened', () => {
    const picked = { ...same(), name: 'Sweet Box Bakery', address: '400 Arch St', details: { ...same().details, hours: { mon: { open: '10:00', close: '19:00' } } } }
    expect(rows.filter((r) => rowChanged(r, item, picked)).map((r) => r.id)).toEqual(['name', 'contact', 'hours'])
  })

  it('a shul: a change in one box marks that box only', () => {
    const shul = editorRows(SHUL, {})
    const minyanim: Minyan[] = [
      { id: 'a', tefillah: 'shacharis', days: ['sat'], time: '9:00am' },
      { id: 'b', tefillah: 'shacharis', days: ['mon'], time: '7:15am' },
    ]
    const was = { ...item, category: 'synagogue', minyanim } as unknown as DirectoryResource
    const now: EditorValues = { name: was.name, address: was.address!, phone: was.phone!, details: { minyanim: [minyanim[0], { ...minyanim[1], time: '7:00am' }] } }
    expect(shul.filter((r) => rowChanged(r, was, now)).map((r) => r.id)).toEqual(['minyans:weekday'])
  })

  // Oct 17: a food place's menu link sits on its Main dishes screen.
  it('a food place: a new menu link marks its Main dishes row; a grocery has none to change', () => {
    const withMenu = { ...item, menuUrl: 'https://sweetbox.example/menu' } as unknown as DirectoryResource
    const moved = { ...same(), details: { ...same().details, menuUrl: 'https://sweetbox.example/new-menu' } }
    expect(rows.filter((r) => rowChanged(r, withMenu, moved)).map((r) => r.id)).toEqual(['items'])
    expect(rows.filter((r) => rowChanged(r, withMenu, { ...same(), details: { ...same().details, menuUrl: 'https://sweetbox.example/menu' } }))).toEqual([])
    const grocery = editorRows(GROCERY, {})
    expect(grocery.filter((r) => r.kind === 'items' && rowChanged(r, withMenu, moved))).toEqual([])
  })

  // The user, Oct 20: adding a food place, a menu link alone left Main
  // dishes under "Not on the listing yet", as if nothing had been entered.
  it('a menu link fills the Main dishes row, and says so, with no dishes yet', () => {
    const withLink = values({ menuUrl: 'https://sweetbox.example/menu' })
    expect(rowIsEmpty(row('items'), withLink)).toBe(false)
    expect(rowSummary(row('items'), withLink, timeText)).toBe('Menu link')
    expect(rowSummary(row('items'), values({ dishes: ['Pizza'], menuUrl: 'https://sweetbox.example/menu' }), timeText)).toBe('1 · Pizza · Menu link')
    expect(rowIsEmpty(row('items'), values({ menuUrl: '' }))).toBe(true)
    // A grocery's items have no menu link.
    const groceryItems = editorRows(GROCERY, {}).find((r) => r.id === 'items')!
    expect(rowIsEmpty(groceryItems, withLink)).toBe(true)
  })
})

// A Record on purpose: a new field type is a compile error here until it's
// given a sample, so it can't quietly go missing from the editor.
describe('every field type has a row', () => {
  const SAMPLE: Record<import('./categories').FieldType, true> = {
    eruvStatus: true,
    mapLine: true,
    events: true,
    image: true,
    contacts: true,
    url: true,
    hours: true,
    minyanim: true,
    tags: true,
    boolean: true,
    select: true,
    text: true,
    textarea: true,
    tel: true,
    number: true,
  }
  it('a field of each type, shown on the listing, is in some row', () => {
    const fields = (Object.keys(SAMPLE) as (keyof typeof SAMPLE)[]).map((type) => ({ key: type === 'image' ? 'photo' : `f_${type}`, label: type, type, ...(type === 'select' ? { options: [{ label: 'A', value: 'a' }] } : {}) }))
    const rows = editorRows({ ...FOOD, detailFields: fields }, {})
    const placed = rows.flatMap((r) => r.fields.map((f) => f.key))
    for (const f of fields) expect(placed, f.type).toContain(f.key)
  })
})

// Board S1 (Nov 30): an eruv's Edit listing is Name, Status, Where it goes,
// its links, then Map, each saying where it's read from, not "[object Object]".
describe('an eruv’s Status and Map rows', () => {
  const eruv = makeCategory({ id: 'eruv-information', ...ERUV_PAGE_START })
  const rows = editorRows(eruv, {})
  it('Status after Name, Map last', () => {
    expect(rows[0].id).toBe('name')
    expect(rows[1].id).toBe('field:eruvStatus')
    expect(rows.at(-1)!.id).toBe('field:eruvMap')
  })
  it('say which site they’re read from', () => {
    const status = rows.find((r) => r.id === 'field:eruvStatus')!
    const map = rows.find((r) => r.id === 'field:eruvMap')!
    const v = values({ eruvStatus: { page: 'https://www.centercityeruv.com/status' }, eruvMap: { url: 'https://www.google.com/maps/d/viewer?mid=1' } })
    expect(rowSummary(status, v, timeText)).toBe('centercityeruv.com')
    expect(rowSummary(map, v, timeText)).toBe('google.com')
    expect(rowSummary(status, values({ eruvStatus: { email: 'status@eruv.org' } }), timeText)).toBe('status@eruv.org')
  })
})

// The user, Oct 23: Edit listing adds this week's schedule, or that there's
// no minyan this week (thisWeekEdit.ts).
describe('a shul’s This week’s schedule row', () => {
  const week = { from: '2026-10-25', to: '2026-10-31' }
  const row = (details: Record<string, unknown>) => editorRows(SHUL, details, { week }).find((r) => r.id === 'minyans:this_week')!
  const post = (extra: object) => ({ id: 'p', name: 'Times for Oct 25 – Oct 31', from: week.from, to: week.to, mode: 'replace', kind: 'week', ...extra })
  const none = { minyanim_schedules: [post({ whole: true, minyanim: [] })] }
  const times = { minyanim_schedules: [post({ minyanim: [{ id: 'x', tefillah: 'shacharis', on: ['2026-10-31'], time: '9:30am' }] })] }

  it('comes after the usual times, for the week it’s given, and only then', () => {
    expect(titles(editorRows(SHUL, {}, { week }))).toEqual(['Name', 'Denomination', 'Usual weekday times', 'Usual Shabbos times', 'This week’s schedule', 'Address, phone and website'])
    expect(row({})).toMatchObject({ kind: 'minyans', box: 'this_week', week })
    expect(opensInPlace(row({}))).toBe(false)
  })

  it('with no week posted, it’s under Not on the listing yet', () => {
    expect(rowIsEmpty(row({}), values({}))).toBe(true)
    // Last week's doesn't fill it.
    const last = { minyanim_schedules: [{ ...post({ minyanim: [] }), from: '2026-10-18', to: '2026-10-24' }] }
    expect(rowIsEmpty(row(last), values(last))).toBe(true)
  })

  it('says the week’s dates, then its times, or No minyan', () => {
    expect(rowIsEmpty(row(none), values(none))).toBe(false)
    expect(rowSummary(row(none), values(none), timeText)).toBe('Oct 25 – Oct 31 · No minyan')
    expect(rowSummary(row(times), values(times), timeText)).toBe('Oct 25 – Oct 31 · Shacharis 9:30 AM')
  })

  // Mekor's post ran Oct 23 – Oct 31: its Oct 24 time isn't this week's.
  it('goes by the times dated in the week, not all the post has', () => {
    const across = { minyanim_schedules: [{ ...post({ minyanim: [{ id: 'y', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:15am' }] }), from: '2026-10-23' }] }
    expect(rowIsEmpty(row(across), values(across))).toBe(true)
    expect(rowSummary(row(across), values(across), timeText)).toBe('')
    const both = { minyanim_schedules: [{ ...post({ minyanim: [{ id: 'y', tefillah: 'shacharis', on: ['2026-10-24'], time: '9:15am' }, { id: 'x', tefillah: 'mincha', on: ['2026-10-26'], time: '4:45pm' }] }), from: '2026-10-23' }] }
    expect(rowSummary(row(both), values(both), timeText)).toBe('Oct 25 – Oct 31 · Mincha 4:45 PM')
  })

  it('an admin also has next week’s', () => {
    const next = { from: '2026-11-01', to: '2026-11-07' }
    const got = editorRows(SHUL, {}, { week, nextWeek: next }).find((r) => r.id === 'minyans:next_week')!
    expect(got).toMatchObject({ title: 'Next week’s schedule', box: 'this_week', week: next })
    expect(editorRows(SHUL, {}, { week }).some((r) => r.id === 'minyans:next_week')).toBe(false)
  })

  it('is Changed when the week is', () => {
    const was = { id: 'r', name: 'A place', category: 'synagogue' } as unknown as DirectoryResource
    expect(rowChanged(row({}), was, values({}))).toBe(false)
    expect(rowChanged(row(none), was, values(none))).toBe(true)
    expect(rowChanged(row(none), { ...was, ...none } as unknown as DirectoryResource, values(none))).toBe(false)
  })
})

describe('splitContact (an admin’s listing, Listing6)', () => {
  const category = makeCategory({ id: 'food', detailFields: [] })
  it('gives address and phone a row each, so each can name its own job', () => {
    const on = editorRows(category, {}, { splitContact: true }).filter((r) => r.kind === 'contact')
    expect(on.map((r) => r.id)).toEqual(['contact:address', 'contact:phone'])
    expect(on.map((r) => rowSummary(r, values({}, { address: '1 Main', phone: '215' }), timeText))).toEqual(['1 Main', '215'])
    expect(on.map((r) => rowIsEmpty(r, values({}, { address: '1 Main' })))).toEqual([false, true])
  })
})

// Events (Dec 5): one built-in field, its own row at the end, opened on a
// screen of its own like the dishes, and a change to any event marks it.
describe('a place’s events', () => {
  const [food] = withEventsField([FOOD], true)
  const rows = editorRows(food, {})
  const row = rows.find((r) => r.id === 'field:events')!
  const party = { id: 'p', name: 'Chanukah party', date: '2026-12-09' }
  const item = { id: '1', category: 'restaurant', name: 'A place', anchorId: 'all', distance: 0, events: [party] } as unknown as DirectoryResource

  it('is the last row, called Events, on its own screen', () => {
    expect(titles(rows).at(-1)).toBe('Events')
    expect(opensInPlace(row)).toBe(false)
  })

  it('is empty with none, says their names, and is marked when one changes', () => {
    expect(rowIsEmpty(row, values({ events: [] }))).toBe(true)
    expect(rowIsEmpty(row, values({ events: [{ name: 'No date' }] }))).toBe(true)
    expect(rowSummary(row, values({ events: [party, { id: 'k', name: 'Kiddush', date: '2026-12-12' }] }), timeText)).toBe('Chanukah party, Kiddush')
    expect(rowChanged(row, item, values({ events: [party] }, { name: 'A place' }))).toBe(false)
    expect(rowChanged(row, item, values({ events: [{ ...party, start: '19:30' }] }, { name: 'A place' }))).toBe(true)
  })
})
