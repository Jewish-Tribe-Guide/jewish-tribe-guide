import { describe, expect, it } from 'vitest'
import { makeCategory, makeListing } from '@/test/providerFixtures'
import { changeableFields, fieldsEdit, readFieldChanges } from './fieldChanges'

// The box's "any field" reading (Oct 5): the hechsher, hours, phone, website
// and the rest, from what someone wrote, against the listing as it is now.

const food = makeCategory({
  id: 'restaurant',
  label: 'Food',
  detailFields: [
    { key: 'hours', label: 'Hours', type: 'hours' },
    { key: 'website', label: 'Website', type: 'url' },
    { key: 'kosherCert', label: 'Kosher Certification', type: 'select', options: ['IKC', 'Keystone-K', 'OU'].map((v) => ({ value: v, label: v })) },
    { key: 'kosherPartial', label: 'Everything here is kosher', type: 'boolean' },
    { key: 'dishes', label: 'Main dishes', type: 'tags' },
    { key: 'photo', label: 'Photo', type: 'image' },
  ],
})
const mikvah = makeCategory({ id: 'mikvah', label: 'Mikvah', detailFields: [{ key: 'women_s_hours', label: 'Women’s Hours', type: 'hours' }] })
const day = (open: string, close: string) => ({ open, close })
const week = { sun: day('11:00', '21:00'), mon: null, tue: day('11:00', '21:00'), wed: day('11:00', '21:00'), thu: day('11:00', '21:00'), fri: day('11:00', '15:00'), sat: null }
const sayShe = makeListing({ id: 'say', name: 'Say She Ate', category: 'restaurant', address: '1408 South St', phone: '(215) 650-7577', hours: week, kosherCert: 'IKC', website: 'https://old.example' })
const hours = (h: Partial<{ days: string[] | 'all'; open: string | null; close: string | null; closed: boolean; when: 'every_week' | 'one_day' | 'unclear' }>) => ({
  days: ['wed'],
  open: null,
  close: null,
  closed: false,
  when: 'every_week' as const,
  ...h,
}) as never

describe('changeableFields', () => {
  it('is the name, address, phone and every field a person types or picks, never items, times or photos', () => {
    expect(changeableFields(food).map((f) => f.key)).toEqual(['name', 'address', 'phone', 'hours', 'website', 'kosherCert', 'kosherPartial'])
    expect(changeableFields(makeCategory({ hasAddress: false, hasPhone: false })).map((f) => f.key)).toEqual(['name'])
  })
})

describe('readFieldChanges', () => {
  it('changes a hechsher to one of the category’s choices, however it was written', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'kosherCert', value: 'keystone k' }])
    expect(r.values).toEqual({ kosherCert: 'Keystone-K' })
    expect(r.lines).toEqual(['Kosher Certification: IKC → Keystone-K'])
  })

  it('keeps a choice the category doesn’t have as a note for the admin, never in the field', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'kosherCert', value: 'Chof-K' }])
    expect(r.values).toEqual({})
    expect(r.notes).toEqual(['Kosher Certification: “Chof-K” isn’t one of the guide’s choices'])
  })

  it('formats a phone and a website the way the forms do, and says what they were', () => {
    const r = readFieldChanges(food, sayShe, [
      { key: 'phone', value: '215-555-0199' },
      { key: 'website', value: 'sayshe.com' },
    ])
    expect(r.values).toEqual({ phone: '(215) 555-0199', website: 'https://sayshe.com' })
    expect(r.lines).toEqual(['Phone: (215) 650-7577 → (215) 555-0199', 'Website: https://old.example → https://sayshe.com'])
  })

  it('changes one day of the week, keeping the rest, a line for the day', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'hours', hours: hours({ days: ['wed'], close: '15:00' }) }])
    expect(r.values.hours).toEqual({ ...week, wed: day('11:00', '15:00') })
    expect(r.lines).toEqual(['Hours, Wednesday: 11:00 AM–9:00 PM → 11:00 AM–3:00 PM'])
    expect(r.askWhen).toBeNull()
  })

  it('asks “every Wednesday, or just this one?” when a day is named and it wasn’t said', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'hours', hours: hours({ close: '15:00', when: 'unclear' }) }])
    expect(r.askWhen).toMatchObject({ key: 'hours', question: 'Every Wednesday, or just this one?' })
    expect(r.askWhen!.oneDay).toContain('one day only: closes 3:00 PM')
  })

  it('takes “until 4 now”, with no day named, as every day it’s open, from now on', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'hours', hours: hours({ days: 'all', close: '16:00', when: 'unclear' }) }])
    expect(r.askWhen).toBeNull()
    expect(r.values.hours).toMatchObject({ sun: day('11:00', '16:00'), mon: null, fri: day('11:00', '16:00'), sat: null })
  })

  it('closes a day', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'hours', hours: hours({ days: ['sun'], closed: true }) }])
    expect(r.lines).toEqual(['Hours, Sunday: 11:00 AM–9:00 PM → Closed'])
  })

  // A one-day change ("closing early this Friday") has nowhere to go in a
  // week's hours: the admin sees it as a note, and the hours stay.
  it('sends a one-day change to the admin as a note, changing nothing', () => {
    const r = readFieldChanges(food, sayShe, [{ key: 'hours', hours: hours({ days: ['fri'], close: '14:00', when: 'one_day' }) }])
    expect(r.values).toEqual({})
    expect(r.notes[0]).toContain('Hours, Friday, one day only: closes 2:00 PM')
  })

  // Lower Merion's women's hours are 8:30–10:30 PM on dev; "goes until 4pm
  // now" isn't about those, and 8:30 PM–4:00 PM is no day at all.
  it('keeps one time that doesn’t fit the hours listed as a note', () => {
    const lm = makeListing({ category: 'mikvah', women_s_hours: { mon: day('20:30', '22:30'), sun: null } })
    const r = readFieldChanges(mikvah, lm, [{ key: 'women_s_hours', hours: hours({ days: 'all', close: '16:00' }) }])
    expect(r.values).toEqual({})
    expect(r.notes).toEqual(['Women’s Hours, every day: closes 4:00 PM, which doesn’t fit the hours listed (8:30 PM–10:30 PM)'])
  })

  it('says which days isn’t known when a place has no hours and none are named', () => {
    const r = readFieldChanges(mikvah, makeListing({ category: 'mikvah' }), [{ key: 'women_s_hours', hours: hours({ days: 'all', close: '16:00' }) }])
    expect(r.notes).toEqual(['Women’s Hours: closes 4:00 PM, but which days isn’t said'])
  })

  it('hours read for a section turn that section on, or the listing wouldn’t show them', () => {
    const withFlag = makeCategory({
      id: 'mikvah',
      label: 'Mikvah',
      detailFields: [
        { key: 'womenTevillah', label: 'Women’s', type: 'boolean' },
        { key: 'women_s_hours', label: 'Women’s Hours', type: 'hours', audienceKey: 'womenTevillah' },
      ],
    })
    const read = [{ key: 'women_s_hours', hours: hours({ days: ['mon'], open: '20:00', close: '22:00' }) }]
    expect(readFieldChanges(withFlag, makeListing({ category: 'mikvah' }), read).values.womenTevillah).toBe(true)
    expect(readFieldChanges(withFlag, makeListing({ category: 'mikvah', womenTevillah: true }), read).values).not.toHaveProperty('womenTevillah')
  })

  it('changes nothing it already says, and nothing it isn’t a field of', () => {
    const r = readFieldChanges(food, sayShe, [
      { key: 'kosherCert', value: 'IKC' },
      { key: 'dishes', value: 'Pizza' },
      { key: 'nope', value: 'x' },
    ])
    expect(r.values).toEqual({})
    expect(r.held).toEqual(['Kosher Certification: already says that'])
  })
})

describe('fieldsEdit', () => {
  it('files only what a person can change, checked again, and only what differs', () => {
    const { submission, lines } = fieldsEdit(food, sayShe, {
      kosherCert: 'Keystone-K',
      website: 'https://old.example',
      dishes: ['Pizza'],
      googleSyncedAt: 'now',
      kosherPartial: 'yes',
      hours: { wed: { open: '11:00', close: '99:00' } },
    })
    expect(lines).toEqual(['Kosher Certification: IKC → Keystone-K'])
    expect(submission.details).toMatchObject({ kosherCert: 'Keystone-K', website: 'https://old.example', hours: week })
    expect(submission.details).not.toHaveProperty('googleSyncedAt')
  })

  it('moves the name, phone and address, dropping the old map pin with the address', () => {
    const withPin = makeListing({ ...sayShe, geo: { lat: 1, lng: 2 } })
    const { submission } = fieldsEdit(food, withPin, { name: 'SayShe Ate', address: '1500 South St', phone: '2155550199' })
    expect(submission).toMatchObject({ name: 'SayShe Ate', address: '1500 South St', phone: '(215) 555-0199', geo: null })
  })
})

// ── A hospital's lists of contacts (Oct 6: Refuah's sections) ─────────────
describe('a list of contacts', () => {
  const hospital = makeCategory({
    id: 'hospital',
    label: 'Hospital',
    detailFields: [
      { key: 'pantry', label: 'Pantry', type: 'contacts' },
      { key: 'rides', label: 'Rides', type: 'contacts', entryFrom: true },
    ],
  })
  const BC = 'Bikur Cholim of Philadelphia'
  const hup = makeListing({ id: 'hup', name: 'HUP', category: 'hospital', rides: [{ name: BC, phones: ['215-805-8668'] }] })

  it('is a field the box can change', () => {
    expect(changeableFields(hospital).map((f) => f.key)).toContain('pantry')
  })

  it('a message’s entries are added, one named like an entry there updates it, and nothing is taken off', () => {
    const read = readFieldChanges(hospital, hup, [
      { key: 'rides', value: [{ name: 'Darchei Chesed', phones: ['(845) 425-4070'], from: 'Monsey' }, { name: 'bikur cholim of philadelphia', note: 'In Philadelphia.' }] },
      { key: 'pantry', value: [{ name: '1st floor, Pavilion Building', who: BC, phones: '215-805-8668' }] },
    ])
    expect(read.values.rides).toEqual([
      { name: 'bikur cholim of philadelphia', phones: ['215-805-8668'], note: 'In Philadelphia.' },
      { name: 'Darchei Chesed', phones: ['(845) 425-4070'], from: 'Monsey' },
    ])
    expect(read.values.pantry).toEqual([{ name: '1st floor, Pavilion Building', who: BC, phones: ['215-805-8668'] }])
    // A line an entry added, never "[object Object]".
    expect(read.lines).toContain('Rides: + From Monsey: Darchei Chesed · (845) 425-4070')
    expect(read.lines).toContain(`Pantry: + 1st floor, Pavilion Building · ${BC} · (215) 805-8668`)
    expect(read.lines.join('\n')).not.toContain('[object Object]')
  })

  it('what the list already says is no change; something that isn’t an entry is nothing', () => {
    const read = readFieldChanges(hospital, hup, [
      { key: 'rides', value: [{ name: BC, phones: ['215-805-8668'] }] },
      { key: 'pantry', value: 'Pavilion Building' },
    ])
    expect(read.values).toEqual({})
    expect(read.held).toContain('Rides: already says that')
  })

  it('Send checks the list again and sends only a changed one', () => {
    const sent = fieldsEdit(hospital, hup, { rides: [{ name: BC, phones: ['215-805-8668'] }], pantry: [{ name: 'Pavilion', junk: 1 }, 'nope'] })
    expect(sent.submission.details).toMatchObject({ pantry: [{ name: 'Pavilion' }] })
    expect(sent.lines).toEqual(['Pantry: + Pavilion'])
  })
})

// ── A place's events (Dec 5): a flyer or a newsletter read in + Add ─────────
describe('a place’s events', () => {
  const shul = makeCategory({ id: 'synagogue', label: 'Synagogue', detailFields: [{ key: 'events', label: 'Events', type: 'events' }] })
  const party = { id: 'p', name: 'Chanukah party', date: '2026-12-09', source: 'its website', read: '2026-12-01' }
  const mekor = makeListing({ id: 'mekor', name: 'Mekor', category: 'synagogue', events: [party] })

  it('adds what was read and updates the same event, taking nothing off', () => {
    const r = readFieldChanges(shul, mekor, [
      { key: 'events', value: [{ name: 'Chanukah Party', date: '2026-12-09', start: '19:30' }, { name: 'Shiur', date: '2026-12-10', source: 'its newsletter' }] },
    ])
    const events = r.values.events as { name: string; start?: string }[]
    expect(events.map((e) => e.name)).toEqual(['Chanukah Party', 'Shiur'])
    expect(events[0].start).toBe('19:30')
    expect(r.lines).toEqual([
      'Events: Wed, Dec 9: Chanukah party · From its website, Tue, Dec 1 → Wed, Dec 9, 7:30 PM: Chanukah Party · From its website, Tue, Dec 1',
      'Events: + Thu, Dec 10: Shiur · From its newsletter',
    ])
  })

  it('says so when the list already has it, and reads nothing from what is not an event', () => {
    expect(readFieldChanges(shul, mekor, [{ key: 'events', value: [{ name: 'Chanukah party', date: '2026-12-09' }] }]).held).toEqual(['Events: already says that'])
    expect(readFieldChanges(shul, mekor, [{ key: 'events', value: [{ name: 'Party' }] }]).unread).toHaveLength(1)
  })

  it('stamps an event new or changed at Send with the day it was read, and leaves the rest', () => {
    const sent = [party, { id: 'k', name: 'Kiddush', date: '2026-12-12' }]
    const { submission } = fieldsEdit(shul, mekor, { events: sent }, { today: '2026-12-05' })
    expect((submission.details as { events: unknown[] }).events).toEqual([party, { id: 'k', name: 'Kiddush', date: '2026-12-12', read: '2026-12-05' }])
  })
})
