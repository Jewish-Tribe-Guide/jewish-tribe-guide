import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import { groupEdit, waitingGroups } from './waitingGroups'
import { waitingAnswers } from './waitingAnswers'
import type { Jobs } from './useWatchJobs'
import type { Watch, WatchCheck } from '@/lib/watches'
import type { GooglePlace } from '@/lib/googleJob'
import type { Minyan } from '@/lib/davening'
import type { Finding } from '@/lib/watchFindings'

const NOW = Date.parse('2026-10-25T12:00:00Z')
const AT = '2026-10-25T07:48:00Z'

const check = (over: Partial<WatchCheck> = {}): WatchCheck => ({ at: AT, what: 'times', from: 'page', result: 'agrees', read: [], differences: [], queue: null, ...over })
const watch = (id: string, url: string, over: Partial<Watch> = {}): Watch => ({
  id,
  communityId: 'philly',
  kind: 'website',
  url,
  resourceId: 'p',
  label: null,
  active: true,
  createdAt: AT,
  createdBy: null,
  lastRunAt: AT,
  lastOkAt: AT,
  lastError: null,
  failingSince: null,
  lastFiled: null,
  pageHash: 'h',
  pageChangedAt: null,
  lastCheck: check(),
  ...over,
})
const minyan = (id: string, tefillah: Minyan['tefillah'], days: Minyan['days'], time: string): Minyan => ({ id, tefillah, days, time })
const google = (over: Partial<GooglePlace> = {}): GooglePlace => ({
  id: 'p',
  name: 'Mekor Habracha',
  street: null,
  address: null,
  category: 'synagogue',
  categoryLabel: 'Synagogues',
  href: '/philly/synagogue/mekor',
  matched: true,
  section: 'checked',
  fields: [
    { field: 'name', label: 'Name', value: 'Mekor Habracha', by: { kind: 'google' } },
    { field: 'phone', label: 'Phone', value: '(215) 525-4246', by: { kind: 'google' } },
    { field: 'website', label: 'Website', value: 'https://mekorhabracha.org/', by: { kind: 'google' } },
  ],
  readAt: '2026-10-19T08:00:00Z',
  failedAt: null,
  notOnGoogle: null,
  closure: null,
  compare: null,
  ...over,
})
const finding = (over: Partial<Finding> = {}): Finding => ({ id: 'f1', operation: 'update', targetId: 'p', name: 'Mekor Habracha', from: 'its website', says: 'Its page says', named: null, at: AT, notes: [], lines: [], ...over })
const counts = { checked: 0, toCheck: 0, cantRead: 0, didntLoad: 0 }
const jobs = (over: Jobs): Jobs => ({ categories: [], dishes: [], hospitals: [], hours: { name: 'Mikvah hours', places: [] }, times: { name: 'Shul times', places: [] }, eruvim: null, kosher: null, google: { counts, places: [] }, ...over })

// As dev's restaurants are set up, their hechsher alone.
const restaurant = (certs: string[]) =>
  makeCategory({
    id: 'restaurant',
    detailFields: [{ key: 'kosherCert', label: 'Kosher Certification', type: 'select', renderAs: 'badge', caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' }, options: certs.map((v) => ({ label: v, value: v })) }],
  } as never)

const WEEKDAY = [minyan('a', 'shacharis', ['mon', 'tue', 'wed', 'thu', 'fri'], '6:45 AM')]
const shul = (findings: Finding[]) => ({
  id: 'p',
  name: 'Mekor Habracha',
  href: '/philly/synagogue/mekor',
  website: 'https://mekorhabracha.org',
  pages: [{ watch: watch('w1', 'https://mekorhabracha.org/davening', { lastCheck: check({ parts: [{ part: 'weekday', size: 1 }, { part: 'shabbos', size: 1 }] }) }) }],
  off: false,
  offSince: null,
  reason: null,
  fields: ['Minyanim'],
  times: { key: 'minyanim', minyanim: [...WEEKDAY, minyan('b', 'shacharis', ['sat'], '9:15 AM')], schedules: [] },
  findings,
})

describe('waitingGroups', () => {
  it('groups a shul’s changes by where they came from, and lists the rest up to date', () => {
    const times = finding({
      page: 'https://mekorhabracha.org/davening',
      part: 'weekday',
      times: { field: {} as never, current: WEEKDAY, proposed: [minyan('a', 'shacharis', ['mon', 'tue', 'wed', 'thu', 'fri'], '6:30 AM')], currentSchedules: [], proposedSchedules: [] },
    })
    const g = google({ compare: { at: '2026-10-24T08:00:00Z', rows: [{ field: 'phone', label: 'Phone', google: '(215) 525-4247', changed: true }, { field: 'name', label: 'Name', google: 'Mekor Habracha', changed: false }] } })
    const w = waitingGroups('p', jobs({ times: { name: 'Shul times', places: [shul([times]) as never] }, google: { counts, places: [g] } }), NOW)
    expect(w.groups.map((x) => [x.key, x.page?.text, x.when])).toEqual([
      ['times:https://mekorhabracha.org/davening', 'mekorhabracha.org/davening', 'Oct 25'],
      ['google', 'its Google listing', 'Oct 24'],
    ])
    // In a box named for its part (the user, Oct 27: "hard to tell which
    // of the shul schedules it's updating"), a row a minyan, as the job
    // page drew it (Oct 28: "the way we displayed minyan times before we
    // changed was normal and good").
    expect(w.groups[0].lines).toEqual([])
    expect(w.groups[0].boxes).toEqual([{ name: 'Usual weekday times', groups: [{ head: 'Monday to Friday', rows: [{ name: 'Shacharis', right: '6:30 AM', was: '6:45 AM', mark: 'changed' }] }] }])
    expect(w.groups[0].decide).toEqual({ kind: 'findings', ids: ['f1'] })
    expect(w.groups[1].lines).toEqual([{ label: 'Phone', value: '(215) 525-4247', old: '(215) 525-4246' }])
    expect(w.groups[1].decide).toEqual({ kind: 'google' })
    // Its weekday times and its phone are in the groups; the rest is up to date.
    expect(w.checked.map((l) => l.label)).toEqual(['Usual Shabbos times', 'Name', 'Website'])
  })

  // Oct 27 (the user): Sons of Israel's and the Shtiebel's weeks showed a
  // line or three, and Edit a whole week: "Are those new or not?"
  describe('this week’s schedule', () => {
    const day = (id: string, tefillah: Minyan['tefillah'], on: string, time: string) => ({ id, tefillah, on: [on], time })
    const week = (minyanim: ReturnType<typeof day>[]) => ({ id: 'w', name: 'Times for Oct 26 – Oct 31', from: '2026-10-26', to: '2026-10-31', mode: 'replace' as const, kind: 'week' as const, minyanim })
    const lines = (currentSchedules: ReturnType<typeof week>[], proposedSchedules: ReturnType<typeof week>[]) =>
      waitingGroups(
        'p',
        jobs({ times: { name: 'Shul times', places: [shul([finding({ page: 'https://mekorhabracha.org/davening', part: 'week', times: { field: {} as never, current: WEEKDAY, proposed: WEEKDAY, currentSchedules, proposedSchedules } })]) as never] } }),
        NOW,
      ).groups[0].boxes
    const read = week([day('1', 'shacharis', '2026-10-26', '6:45am'), day('2', 'shacharis', '2026-10-27', '7:00am'), day('3', 'mincha', '2026-10-27', '5:45pm')])

    // The user, Oct 28: "Unchanged 6 minyanim" said nothing; every minyan,
    // what stays plain, what comes off crossed out.
    it('the usual times: every minyan, what changes marked', () => {
      const three = [...WEEKDAY, minyan('m', 'mincha', ['mon', 'tue', 'wed', 'thu'], '1:30 PM'), minyan('n', 'maariv', ['mon', 'tue', 'wed', 'thu'], '9:00 PM')]
      const f = finding({ part: 'weekday', times: { field: {} as never, current: three, proposed: [WEEKDAY[0], { ...three[1], time: '1:45 PM' }], currentSchedules: [], proposedSchedules: [] } })
      const rows = waitingGroups('p', jobs({ times: { name: 'Shul times', places: [shul([f]) as never] } }), NOW).groups[0].boxes!.flatMap((b) => b.groups.flatMap((g) => g.rows))
      expect(rows).toEqual([
        { name: 'Shacharis', right: '6:45 AM', mark: 'same' },
        { name: 'Mincha', right: '1:45 PM', was: '1:30 PM', mark: 'changed' },
        { name: 'Maariv', right: '9:00 PM', mark: 'gone' },
      ])
    })

    // The user, Oct 27, of Sons of Israel's: "I want to see the whole
    // schedule with the new ones highlighted." Day by day; the ones as
    // usual (or as the listing has them) plain.
    // "nothing matched!! It only matched usual. This is a different
    // schedule": a week the listing hasn't got is new, all of it, not
    // compared with the usual times.
    it('a new week: the whole week by day, all of it new', () => {
      expect(lines([], [read])).toEqual([
        {
          name: 'This week’s schedule, Oct 26 – Oct 31',
          tag: 'New',
          groups: [
            { head: 'Mon, Oct 26', rows: [{ name: 'Shacharis', right: '6:45 AM', mark: 'new' }] },
            {
              head: 'Tue, Oct 27',
              rows: [
                { name: 'Shacharis', right: '7:00 AM', mark: 'new' },
                { name: 'Mincha', right: '5:45 PM', mark: 'new' },
              ],
            },
          ],
        },
      ])
    })

    // The user, Oct 28: "Taken off" should be a cross-out.
    it('a week the listing has: the whole week by day, what’s new or changed marked, what comes off crossed out', () => {
      const had = week([day('1', 'shacharis', '2026-10-26', '6:45am'), day('2', 'shacharis', '2026-10-27', '6:45am'), day('4', 'maariv', '2026-10-27', '9:00pm')])
      expect(lines([had], [read])).toEqual([
        {
          name: 'This week’s schedule, Oct 26 – Oct 31',
          groups: [
            { head: 'Mon, Oct 26', rows: [{ name: 'Shacharis', right: '6:45 AM', mark: 'same' }] },
            {
              head: 'Tue, Oct 27',
              rows: [
                { name: 'Shacharis', right: '7:00 AM', was: '6:45 AM', mark: 'changed' },
                { name: 'Mincha', right: '5:45 PM', mark: 'new' },
                { name: 'Maariv', right: '9:00 PM', mark: 'gone' },
              ],
            },
          ],
        },
      ])
    })
  })

  // The user, Oct 27: "rather than just show one thing that's being added,
  // to also see what else is already there".
  it('a menu’s new dishes, beside the ones it already lists', () => {
    const place = (dishes: string[]) => ({
      id: 'p',
      name: 'Hummus Place',
      href: '/x',
      website: 'https://hummus.example',
      menuUrl: null,
      dishes,
      menuDated: ['Tofu'],
      reading: { status: 'proposed' as const, readAt: AT, sourceUrl: 'https://hummus.example/menu', dishes: [{ name: 'Falafel', quote: 'Falafel', checked: true }, { name: 'Shawarma', quote: 'Shawarma', checked: true }], missing: ['Tofu'] },
    })
    // The user, Oct 28: "didn't the reader used to say the words it got
    // their suggestion from?" and "weren't dishes top down before?"
    const rows = (dishes: string[]) => waitingGroups('p', jobs({ dishes: [place(dishes)] }), NOW).groups[0].boxes!.flatMap((b) => b.groups.flatMap((g) => g.rows))
    expect(rows(['Shawarma', 'Tofu', 'Laffa'])).toEqual([
      { name: 'Tofu', mark: 'gone' },
      { name: 'Falafel', sub: '“Falafel”', mark: 'new' },
      { name: 'Shawarma', sub: '“Shawarma”', mark: 'same' },
      { name: 'Laffa', mark: 'same' },
    ])
    expect(rows([]).map((r) => r.name)).toEqual(['Falafel', 'Shawarma'])
    // A listed dish found by words that don't name it, said so; a new one
    // isn't offered at all (the user, Oct 28).
    const near = { ...place(['Laffa']), reading: { ...place([]).reading, dishes: [{ name: 'Falafel', quote: 'Falafel', checked: true }, { name: 'Laffa', quote: 'wrapped in bread', checked: true, named: false }, { name: 'Hummus', quote: 'chickpeas', checked: true, named: false }] } }
    expect(waitingGroups('p', jobs({ dishes: [near] }), NOW).groups[0].boxes![0].groups[0].rows).toEqual([
      { name: 'Falafel', sub: '“Falafel”', mark: 'new' },
      { name: 'Laffa', sub: '“wrapped in bread”', flag: 'these words don’t name it', mark: 'same' },
    ])
    // A dish read from a picture of the menu isn't checked against the
    // page, so it says where it came from (the user, Nov 4: "some menus
    // didn't read and then randomly 'read' and I'm pretty skeptical").
    const seen = { ...place([]), reading: { ...place([]).reading, dishes: [{ name: 'Brisket', quote: 'Slow Roasted Brisket', checked: false, picture: true as const }, { name: 'Kugel', quote: 'side of kugel', checked: false, named: false, picture: true as const }] } }
    expect(waitingGroups('p', jobs({ dishes: [seen] }), NOW).groups[0].boxes![0].groups[0].rows).toEqual([{ name: 'Brisket', sub: '“Slow Roasted Brisket”', flag: 'from a picture', mark: 'new' }])
    const both = { ...place(['Kugel']), reading: seen.reading }
    expect(waitingGroups('p', jobs({ dishes: [both] }), NOW).groups[0].boxes![0].groups[0].rows.find((r) => r.name === 'Kugel')?.flag).toBe('from a picture · these words don’t name it')
  })

  // Oct 25 (the user): "grocery should go to grocery". A grocery's own
  // website, read for the phone Google doesn't have, waits here.
  it('a grocery’s website finding: its page, what it would change, Accept or Keep as is', () => {
    const phone = finding({ name: 'GIANT', page: 'https://giantfoodstores.com/stores/1', section: 'contact', lines: [{ key: 'phone', label: 'Phone', before: '(215) 555-0100', after: '(215) 555-0199' }] as never })
    const store = { id: 'p', name: 'GIANT', category: 'grocery', href: '/philly/grocery/giant', pages: [{ watch: watch('w1', 'https://giantfoodstores.com/stores/1') }], findings: [phone] }
    const w = waitingGroups('p', jobs({ sites: [store], google: { counts, places: [google({ name: 'GIANT', category: 'grocery' })] } }), NOW)
    expect(w.groups.map((x) => [x.key, x.job, x.page?.text, x.when])).toEqual([['sites:https://giantfoodstores.com/stores/1', 'sites', 'giantfoodstores.com/stores/1', 'Oct 25']])
    expect(w.groups[0].lines).toEqual([{ label: 'Phone', value: '(215) 555-0199', old: '(215) 555-0100' }])
    expect(w.groups[0].decide).toEqual({ kind: 'findings', ids: ['f1'] })
  })

  // Oct 26: a list that has it by a near name offers It's … now, as the
  // Kosher page did.
  it('off a list that has it by a near name: says the name it has', () => {
    const off = finding({ id: 'k1', operation: 'delete', from: 'Keystone-K’s list', name: 'Stephen’s Cafe', notes: ['Not on Keystone-K’s list. The list does have "Stephen’s Cafe & Grill" (https://keystonek.example/stephens)'] })
    const kosher = {
      available: true,
      categories: [restaurant(['Keystone-K'])],
      lists: [{ list: 'keystone' as const, url: 'https://keystonek.example/list', watch: null, error: null, entries: 1, updated: null }],
      counts: { ...counts, notListed: 0 },
      places: [{ id: 'p', name: 'Stephen’s Cafe', category: 'restaurant', certs: ['Keystone-K'], levels: [], on: [], differences: [], href: '/x', box: { kosherCert: ['Keystone-K'] }, findings: [off] }],
      newPlaces: [],
    }
    expect(waitingGroups('p', jobs({ kosher: kosher as never }), NOW).groups[0].decide).toEqual({ kind: 'off', id: 'k1', renamed: 'Stephen’s Cafe & Grill' })
  })

  it('puts off a list first, then Google’s closure, then the changes', () => {
    const off = finding({ id: 'k1', operation: 'delete', from: 'Keystone-K’s list', name: 'Stephen’s Cafe' })
    const hours = finding({ id: 'h1', page: 'https://stephens.example/hours', lines: [{ key: 'hours', label: 'Hours', before: 'Sun–Thu 11 AM–9 PM', after: 'Sun–Thu 11 AM–10 PM', choosable: true }] })
    const kosher = {
      available: true,
      categories: [restaurant(['Keystone-K'])],
      lists: [{ list: 'keystone' as const, url: 'https://keystonek.example/list', watch: null, error: null, entries: 1, updated: null }],
      counts: { ...counts, notListed: 0 },
      places: [{ id: 'p', name: 'Stephen’s Cafe', category: 'restaurant', certs: ['Keystone-K'], levels: [], on: [], differences: [], href: '/x', box: { kosherCert: ['Keystone-K'] }, findings: [off] }],
      newPlaces: [],
    }
    const g = google({
      name: 'Stephen’s Cafe',
      fields: [{ field: 'website', label: 'Website', value: 'https://stephens.example/home', by: { kind: 'google' } }],
      closure: { status: 'CLOSED_TEMPORARILY', shownOpen: false, since: '2026-10-12T08:00:00Z', readAt: '2026-10-25T06:00:00Z', kept: null },
    })
    const mikvah = { id: 'p', name: 'Stephen’s Cafe', href: '/x', website: null, pages: [], off: false, offSince: null, reason: null, fields: [], findings: [hours] }
    const js = jobs({ kosher: kosher as never, google: { counts, places: [g] }, hours: { name: 'Mikvah hours', places: [mikvah as never] } })
    const w = waitingGroups('p', js, NOW)
    expect(w.groups.map((x) => x.key)).toEqual(['off:k1', 'closure', 'hours:https://stephens.example/hours'])
    // Edit, right there: the Kosher box for the list's removal; none for a
    // closure, nor for hours read line by line (no box of their own).
    expect(w.groups.map((x) => groupEdit(x, 'p', js)?.kind ?? null)).toEqual(['boxes', null, null])
    const [o, c, h] = w.groups
    expect(o.lines).toEqual([{ label: 'Hechsher', value: 'None', old: 'Keystone-K' }])
    expect(o.page).toEqual({ text: 'Keystone-K’s list', url: 'https://keystonek.example/list' })
    expect(o.decide).toEqual({ kind: 'off', id: 'k1' })
    // A website by its address alone, as drawn.
    expect(o.facts).toEqual([
      { label: 'Its website', value: 'stephens.example', url: 'https://stephens.example/home' },
      { label: 'Google', value: 'Closed for now' },
    ])
    expect(c.lines).toEqual([{ label: 'Open or closed', value: 'Closed for now', old: 'Open' }])
    expect(c.facts[0]).toEqual({ label: 'On the site', value: 'Shown closed since Oct 12' })
    expect(c.decide).toEqual({ kind: 'closure' })
    expect(h.lines).toEqual([{ label: 'Hours', value: 'Sun–Thu 11 AM–10 PM', old: 'Sun–Thu 11 AM–9 PM' }])
  })

  it('a hechsher change that leaves others takes only the box’s keys', () => {
    const off = finding({ id: 'k1', operation: 'delete', from: 'Keystone-K’s list' })
    const kosher = {
      available: true,
      categories: [restaurant(['IKC', 'Keystone-K'])],
      lists: [],
      counts: { ...counts, notListed: 0 },
      places: [{ id: 'p', name: 'Cafe', category: 'restaurant', certs: [], levels: [], on: [], differences: [], href: '/x', box: { kosherCert: ['IKC', 'Keystone-K'] }, findings: [off] }],
      newPlaces: [],
    }
    const [g] = waitingGroups('p', jobs({ kosher: kosher as never }), NOW).groups
    expect(g.lines).toEqual([{ label: 'Hechsher', value: 'IKC', old: 'IKC, Keystone-K' }])
    expect(g.decide).toEqual({ kind: 'findings', ids: ['k1'], only: { k1: ['kosherCert'] } })
  })

  it('a place only a list has: what it would add, and the archived one it may be', () => {
    const lines = [
      { key: 'name', label: 'Name', before: '—', after: 'Rita’s', choosable: false },
      { key: 'website', label: 'Website', before: '—', after: 'https://www.ritas.example/', choosable: false },
      { key: 'kosherCert', label: 'Kosher Certification', before: '—', after: 'Keystone-K', choosable: false },
    ]
    const f = { ...finding({ id: 'n1', operation: 'create', targetId: null, from: 'Mekor Habracha’s list', name: 'Rita’s', lines, values: { kosherCert: ['Keystone-K'] } }), address: '1 Main St', category: 'restaurant' }
    const kosher = {
      available: true,
      categories: [restaurant(['Keystone-K'])],
      lists: [{ list: 'mekor' as const, url: 'https://mekor.example/list', watch: null, error: null, entries: 1, updated: null }],
      counts: { ...counts, notListed: 0 },
      places: [],
      newPlaces: [{ name: 'Rita’s', address: '1 Main St', on: [], archived: 'Rita’s Water Ice', archivedId: 'r-old', filed: 'queued', findings: [f] }],
    }
    const w = waitingGroups('new:Rita’s', jobs({ kosher: kosher as never }), NOW)
    expect(w.groups).toHaveLength(1)
    expect(w.groups[0]).toMatchObject({
      key: 'new',
      page: { text: 'Mekor Habracha’s list', url: 'https://mekor.example/list' },
      // Its name is the heading; its hechsher as its Kosher box names it.
      lines: [
        { label: 'Address', value: '1 Main St', old: null },
        { label: 'Website', value: 'ritas.example', old: null },
        { label: 'Hechsher', value: 'Keystone-K', old: null },
      ],
      facts: [{ label: 'In the guide', value: 'Archived, as “Rita’s Water Ice”' }],
      // That listing, for Bring it back.
      decide: { kind: 'new', id: 'n1', archivedId: 'r-old' },
    })
    expect(w.checked).toEqual([])
  })

  it('a list’s new place not filed yet: what the list has, and when it will be', () => {
    const kosher = {
      available: true,
      lists: [{ list: 'mekor' as const, url: 'https://mekor.example/list', watch: null, error: null, entries: 1, updated: null }],
      counts: { ...counts, notListed: 0 },
      places: [],
      newPlaces: [{ name: 'Z Candy Bar', address: '2 Main St', on: [{ list: 'mekor' as const, name: 'Z Candy Bar', url: '', says: '' }], archived: null, archivedId: null, filed: 'next' }],
    }
    const [g] = waitingGroups('new:Z Candy Bar', jobs({ kosher: kosher as never }), NOW).groups
    expect(g).toMatchObject({
      page: { text: 'Mekor Habracha’s list', url: 'https://mekor.example/list' },
      lines: [{ label: 'Address', value: '2 Main St', old: null }],
      note: 'Suggested after tomorrow morning’s read, if Google says it’s open.',
      decide: { kind: 'later' },
    })
  })

  // Tracker 110 (Nov 30): a suggestion on its listing's Contact box, as any
  // website's, and Edit opens that box, not an eruv editor of its own.
  it('an eruv’s hotline from its website: its listing’s Contact box', () => {
    const eruv = { id: 'p', name: 'Lower Merion', website: 'https://eruv.example', hotline: '610-555-0100', alertsUrl: null }
    const finding: Finding = {
      id: 'e1', operation: 'update', targetId: 'p', name: 'Lower Merion', from: 'its website', says: 'Its page says', named: 'Lower Merion',
      at: AT, notes: [], page: 'https://eruv.example/',
      lines: [
        { key: 'hotline', label: 'Hotline', before: '610-555-0100', after: '610-555-0199', choosable: true },
        { key: 'alertsUrl', label: 'Email alerts', before: 'None', after: 'https://eruv.example/alerts', choosable: true },
      ],
      section: 'contact', values: { hotline: '610-555-0199', alertsUrl: 'https://eruv.example/alerts' },
    }
    const js = jobs({ eruvim: { eruvim: [eruv], findings: [finding], watches: [], timezone: 'America/New_York' } as never })
    const [g] = waitingGroups('p', js, NOW).groups
    expect(g).toMatchObject({ job: 'eruv', page: { text: 'eruv.example', url: 'https://eruv.example/' } })
    expect(g.lines.map((l) => [l.label, l.old])).toEqual([
      ['Hotline', '610-555-0100'],
      ['Email alerts', 'None'],
    ])
    expect(g.decide).toEqual({ kind: 'findings', ids: ['e1'] })
    expect(groupEdit(g, 'p', js)).toMatchObject({ kind: 'boxes', makers: [expect.any(Function)] })
  })
  // Look again (board Found, Nov 3): what it found, offered, never set.
  it('what Look again found: an eruv’s status page or a place on Google, Use this or Not this', async () => {
    const item = (kind: string, id: string, found: unknown) => ({ kind, id, name: id, why: '', note: null, lastTry: AT, found, stopped: null })
    const lookAgain = {
      available: true,
      leftOut: [],
      items: [
        item('eruv', 'ep', { url: 'https://www.yiep.org/eruv-status', status: 'up', words: 'The eruv is up', at: AT }),
        item('google', 'kg', { placeId: 'ChIJ1', name: 'The Kosher Grill', address: '3601 S Broad St', at: AT }),
      ],
    }
    const [eruv] = waitingGroups('ep', jobs({ lookAgain: lookAgain as never }), NOW).groups
    expect(eruv).toMatchObject({
      page: { url: 'https://www.yiep.org/eruv-status' },
      lines: [{ label: 'Status page', value: 'yiep.org/eruv-status', old: null }],
      facts: [
        { label: 'It says', value: '“The eruv is up”' },
        { label: 'Read as', value: 'Up' },
        { label: 'Found by', value: expect.stringMatching(/^Look again · /) },
      ],
      decide: { kind: 'found', look: 'eruv' },
    })
    const [place] = waitingGroups('kg', jobs({ lookAgain: lookAgain as never }), NOW).groups
    expect(place).toMatchObject({
      page: { text: 'its Google listing', url: expect.stringContaining('query_place_id=ChIJ1') },
      lines: [{ label: 'On Google', value: 'The Kosher Grill, 3601 S Broad St', old: null }],
      decide: { kind: 'found', look: 'google' },
    })

    const posts: unknown[] = []
    const send = { patch: async () => {}, post: async (path: string, body: unknown) => void posts.push([path, body]) }
    const pageAnswers = waitingAnswers(eruv.decide, 'ep', send)
    const placeAnswers = waitingAnswers(place.decide, 'kg', send)
    expect(pageAnswers.map((a) => a.label)).toEqual(['Use this page', 'Not this page'])
    expect(placeAnswers.map((a) => a.label)).toEqual(['Use this place', 'Not this place'])
    await pageAnswers[0].work()
    await placeAnswers[1].work()
    expect(posts).toEqual([
      ['/api/admin/watches/look-again', { action: 'use', kind: 'eruv', id: 'ep' }],
      ['/api/admin/watches/look-again', { action: 'not', kind: 'google', id: 'kg' }],
    ])
  })
})
