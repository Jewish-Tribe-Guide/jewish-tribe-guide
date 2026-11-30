// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { CategoryField, FieldType } from '@/lib/categories'
import { formatAnchorRule, type Minyan } from '@/lib/davening'
import type { ScheduleMinyan, SpecialSchedule } from '@/lib/schedules'
import type { ContactEntry } from '@/lib/contacts'
import type { EnrichedSubmission, ResourceRow } from '@/types'
import { SubmissionCard } from './SubmissionCard'
import { makeCategory } from '@/test/providerFixtures'
import { SYNC_INTERNAL_FIELDS, SHOWN_WHEN_CONFIGURED, SHOWN_WHEN_PROPOSED, MENU_LINK_PROPOSED } from '@/lib/syncFields'

afterEach(() => cleanup())

// ─────────────────────────────────────────────────────────────────────────────
// The moderation queue's one job is showing a moderator exactly what an edit
// proposes. Anything it renders identically before and after is a change they
// approve blind — which is not a cosmetic bug, it's the feature failing
// silently, and it already happened: minyanim were summarised as
// "5 minyanim: Shacharis, Mincha", so changing a time, a day, a note or the
// season produced a byte-identical string and the diff said "unchanged".
//
// Both suites below are keyed on a `Record` of a real type union, so they stop
// compiling when someone adds a field type or a minyan property without
// deciding how a moderator should see it. That's deliberate: a test that has
// to be remembered is a test that goes stale.
// ─────────────────────────────────────────────────────────────────────────────

/** A before/after pair per field type, differing in exactly that field. */
const SAMPLES: Record<FieldType, { field: Omit<CategoryField, 'label'>; before: unknown; after: unknown }> = {
  text: { field: { key: 'f', type: 'text' }, before: 'Old name', after: 'New name' },
  textarea: { field: { key: 'f', type: 'textarea' }, before: 'Old blurb', after: 'New blurb' },
  tel: { field: { key: 'f', type: 'tel' }, before: '215-555-0100', after: '215-555-0199' },
  url: { field: { key: 'f', type: 'url' }, before: 'https://a.example', after: 'https://b.example' },
  number: { field: { key: 'f', type: 'number' }, before: 3, after: 4 },
  boolean: { field: { key: 'f', type: 'boolean' }, before: false, after: true },
  image: { field: { key: 'f', type: 'image' }, before: 'https://img/a.jpg', after: 'https://img/b.jpg' },
  select: {
    field: { key: 'f', type: 'select', options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] },
    before: 'a',
    after: 'b',
  },
  tags: { field: { key: 'f', type: 'tags' }, before: ['Dairy'], after: ['Dairy', 'Pareve'] },
  hours: {
    field: { key: 'f', type: 'hours' },
    before: { mon: { open: '09:00', close: '17:00' } },
    after: { mon: { open: '09:00', close: '18:00' } },
  },
  minyanim: {
    field: { key: 'f', type: 'minyanim' },
    before: [{ id: 'm', tefillah: 'shacharis', days: ['mon'], time: '7:00am' }],
    after: [{ id: 'm', tefillah: 'shacharis', days: ['mon'], time: '7:30am' }],
  },
  contacts: {
    field: { key: 'f', type: 'contacts' },
    before: [{ name: 'Bikur Cholim of Philadelphia', phones: ['215-805-8668'] }],
    after: [{ name: 'Bikur Cholim of Philadelphia', phones: ['215-805-8669'] }],
  },
  eruvStatus: { field: { key: 'f', type: 'eruvStatus' }, before: { page: 'https://eruv.example/status' }, after: { email: 'alerts@eruv.example' } },
  mapLine: { field: { key: 'f', type: 'mapLine' }, before: { url: 'https://eruv.example/map.kml' }, after: { url: 'https://eruv.example/map.kml', leaveOut: ['Old line'] } },
}

function renderDiff(field: Omit<CategoryField, 'label'>, before: unknown, after: unknown) {
  const category = makeCategory({
    id: 'grocery',
    detailFields: [{ ...field, label: 'The Field' } as CategoryField],
  })
  const current = {
    id: 'r1',
    category: 'grocery',
    name: 'Place',
    details: { [field.key]: before },
  } as unknown as ResourceRow
  const submission = {
    id: 's1',
    operation: 'update',
    target_type: 'listing',
    target_id: 'r1',
    payload: { category: 'grocery', name: 'Place', details: { [field.key]: after } },
    note: null,
    status: 'pending',
    submitted_by: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
    current,
  } as unknown as EnrichedSubmission

  return render(
    <SubmissionCard submission={submission} categoriesById={new Map([['grocery', category]])} />,
  )
}

/** The rendered before → after text for the one field under test. */
function diffText(): string {
  const dt = screen.getByText('The Field')
  return dt.parentElement!.textContent ?? ''
}

describe('moderation queue — every field type is legible and diffable', () => {
  for (const [type, { field, before, after }] of Object.entries(SAMPLES) as [FieldType, (typeof SAMPLES)[FieldType]][]) {
    it(`shows a ${type} change as a change`, () => {
      renderDiff(field, before, after)
      const text = diffText()

      // The whole point: an edit must not render identically to what it replaces.
      expect(text).toContain('→')
      // And it must be readable. A moderator learns nothing from "[object
      // Object]" — the failure mode any new object-valued type would hit.
      expect(text).not.toContain('[object Object]')
      expect(text.replace('The Field', '').trim().length).toBeGreaterThan(0)
    })

    it(`shows an unchanged ${type} field as unchanged`, () => {
      renderDiff(field, before, before)
      // No arrow means the card isn't crying wolf on fields nobody touched —
      // noise here is what trains a moderator to skim past real changes.
      expect(diffText()).not.toContain('→')
    })
  }
})

// Board G2 (Nov 30): a visitor's Up or Down on an eruv is the change, and
// the card says it, not the status page that stayed the same.
it('shows a visitor’s Up or Down on an eruv’s status', () => {
  const page = { page: 'https://eruv.example/status' }
  renderDiff({ key: 'f', type: 'eruvStatus' }, page, { ...page, said: { status: 'down', at: '2026-11-27T20:10:00Z' } })
  expect(diffText()).toContain('Down, from a visitor')
  expect(diffText()).toContain('→')
})

// Every property of a Minyan has to be classified. Adding one to the type
// without touching this map is a compile error, which is the point: `season`
// was added to Minyan and the queue went on rendering the old count-only
// summary, so a seasonal edit was invisible to whoever approved it.
const MINYAN_FIELD_VISIBILITY: Record<keyof Minyan, 'shown' | 'deliberately-hidden'> = {
  tefillah: 'shown',
  days: 'shown',
  time: 'shown',
  notes: 'shown',
  season: 'shown',
  // Where people sign up for a minyan that needs it (Oct 16): a link or a
  // phone number from the public, shown so it isn't approved blind.
  signUp: 'shown',
  // Where to join it from home (Oct 22): a Zoom or livestream link, from
  // the public or read off the shul's calendar, shown so it isn't approved
  // blind.
  joinLink: 'shown',
  // Bookkeeping, not content — a moderator has no use for it.
  id: 'deliberately-hidden',
  // `time` is generated from these by formatAnchorRule and kept in sync by the
  // intake form, so it already reads "15 min before Sunset". Asserted below.
  anchor: 'deliberately-hidden',
  offsetMinutes: 'deliberately-hidden',
  // Same deal: formatAnchorRule folds the bounds into `time` as "(between
  // 5:00 PM and 7:00 PM)", so a moderator reads the window in the line they
  // were already reading. Asserted below — a bound edited from 7:00 to 7:15
  // must not approve blind.
  notBefore: 'deliberately-hidden',
  notAfter: 'deliberately-hidden',
}

const MINYAN_CHANGES: Record<string, [Partial<Minyan>, Partial<Minyan>]> = {
  tefillah: [{ tefillah: 'shacharis' }, { tefillah: 'mincha' }],
  days: [{ days: ['mon'] }, { days: ['mon', 'thu'] }],
  time: [{ time: '7:00am' }, { time: '7:30am' }],
  notes: [{ notes: 'Upstairs' }, { notes: 'Downstairs' }],
  season: [{ season: 'winter' }, { season: 'summer' }],
  signUp: [{ signUp: { link: 'https://chat.whatsapp.com/Aa11' } }, { signUp: { link: 'https://chat.whatsapp.com/Bb22' } }],
  joinLink: [{ joinLink: 'https://upenn.zoom.us/j/111' }, { joinLink: 'https://upenn.zoom.us/j/222' }],
}

describe('moderation queue — every minyan property a moderator should see', () => {
  const base: Minyan = { id: 'm1', tefillah: 'shacharis', days: ['mon'], time: '7:00am' }
  const field = { key: 'davening', type: 'minyanim' as const }

  for (const [key, visibility] of Object.entries(MINYAN_FIELD_VISIBILITY)) {
    if (visibility !== 'shown') continue
    it(`surfaces a change to ${key}`, () => {
      const [before, after] = MINYAN_CHANGES[key]
      expect(before, `add a MINYAN_CHANGES entry for "${key}"`).toBeDefined()
      renderDiff(field, [{ ...base, ...before }], [{ ...base, ...after }])
      expect(diffText()).toContain('→')
    })
  }

  it('reflects an anchor change through the generated time text', () => {
    // anchor/offsetMinutes are hidden on the understanding that `time` mirrors
    // them. If that ever stops being true, this is where it shows up.
    renderDiff(
      field,
      [{ ...base, time: '15 min before Sunset', anchor: 'sunset' as const, offsetMinutes: -15 }],
      [{ ...base, time: '30 min before Sunset', anchor: 'sunset' as const, offsetMinutes: -30 }],
    )
    expect(diffText()).toContain('→')
  })

  it('reflects a bounds change through the generated time text', () => {
    const rule = { anchor: 'candle_lighting' as const, offsetMinutes: 0, notBefore: '17:00' }
    renderDiff(
      field,
      [{ ...base, ...rule, notAfter: '19:00', time: formatAnchorRule('candle_lighting', 0, { notBefore: '17:00', notAfter: '19:00' }) }],
      [{ ...base, ...rule, notAfter: '19:15', time: formatAnchorRule('candle_lighting', 0, { notBefore: '17:00', notAfter: '19:15' }) }],
    )
    expect(diffText()).toContain('→')
    expect(diffText()).toContain('7:15 PM')
  })

  it('renders one line per minyan rather than a count', () => {
    renderDiff(
      field,
      [base],
      [base, { id: 'm2', tefillah: 'mincha', days: ['sat'], time: '12:20pm', season: 'winter' as const }],
    )
    const text = diffText()
    expect(text).toContain('12:20pm')
    expect(text).toContain('Winter only')
    // The summary this replaced. It said "2 minyanim: Shacharis, Mincha" and
    // nothing else, which is how a time change came to read as no change.
    expect(text).not.toMatch(/\d+ minyanim:/)
  })
})

// The read-only history view (approved/rejected — no onModerate prop) is
// what the Metrics tiles link to, specifically so "who approved/rejected
// this" has an answer now that a community can have several admins.
describe('read-only history card — who reviewed it', () => {
  function renderHistoryCard(overrides: Partial<EnrichedSubmission> = {}) {
    const submission = {
      id: 's1',
      operation: 'create',
      target_type: 'listing',
      target_id: null,
      payload: { category: 'grocery', name: 'Place', address: '', phone: '', details: {} },
      note: null,
      status: 'approved',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: new Date().toISOString(),
      reviewed_by: null,
      ...overrides,
    } as unknown as EnrichedSubmission
    return render(<SubmissionCard submission={submission} categoriesById={new Map()} />)
  }

  it('shows who reviewed it when reviewed_by is set', () => {
    renderHistoryCard({ reviewed_by: 'jane@example.com' })
    expect(screen.getByText(/by jane@example\.com/)).toBeInTheDocument()
  })

  it('says Approved or Rejected, the words Reports counts them in', () => {
    renderHistoryCard({ status: 'approved' })
    expect(screen.getByText('Approved')).toBeInTheDocument()
    cleanup()
    renderHistoryCard({ status: 'rejected' })
    expect(screen.getByText('Rejected')).toBeInTheDocument()
  })

  it('shows why one was left out, when a reason was given', () => {
    renderHistoryCard({ status: 'rejected', review_reason: 'Already listed' })
    expect(screen.getByText('“Already listed”')).toBeInTheDocument()
  })

  it('shows nothing extra for a submission decided before reviewed_by existed', () => {
    renderHistoryCard({ reviewed_by: null })
    expect(screen.queryByText(/^by /)).not.toBeInTheDocument()
  })

  // How long something's been sitting matters most in the live moderation
  // queue (a reviewer deciding what's overdue), but this line isn't gated on
  // onModerate — it's the same "when was this submitted" fact either way,
  // so the history view gets it too rather than needing a second code path.
  it('shows when it was submitted, separately from when it was reviewed', () => {
    renderHistoryCard({ created_at: '2026-01-05T14:30:00Z', reviewed_at: '2026-01-06T09:00:00Z' })
    expect(screen.getByText(/Submitted Jan 5, 2026/)).toBeInTheDocument()
  })
})

describe('the note a suggestion came with', () => {
  function renderCard(overrides: Partial<EnrichedSubmission>) {
    const submission = {
      id: 's1',
      operation: 'update',
      target_type: 'listing',
      target_id: 'r1',
      payload: { category: 'restaurant', name: 'Place', address: '', phone: '', details: {} },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
      current: null,
      ...overrides,
    } as unknown as EnrichedSubmission
    return render(<SubmissionCard submission={submission} categoriesById={new Map()} onModerate={() => {}} />)
  }

  // The admin checks a change against what it was read from. A watch's
  // edit carried the list's words in its note and the card dropped them.
  it('shows an edit\u2019s note, with its link clickable', () => {
    renderCard({ note: 'Certification: "Dairy"\nhttps://keystone-k.org/kosher/new-york-bagel/' })
    expect(screen.getByText(/Certification: "Dairy"/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'https://keystone-k.org/kosher/new-york-bagel/' })).toHaveAttribute(
      'href',
      'https://keystone-k.org/kosher/new-york-bagel/',
    )
  })

  it('shows a new listing\u2019s note', () => {
    renderCard({ operation: 'create', target_id: null, note: 'On Keystone-K\u2019s list, not in the guide.' })
    expect(screen.getByText(/On Keystone-K\u2019s list, not in the guide\./)).toBeInTheDocument()
  })

  it('shows no empty note box', () => {
    renderCard({ note: null })
    expect(screen.queryByText('Note')).not.toBeInTheDocument()
  })
})

// Real bug, seen by a moderator: a davening-times edit rendered
// "businessStatusBefore UNKNOWN → —" and "businessStatusChangedAt
// 2026-08-31T… → —" under the minyanim, as though the submitter had proposed
// something about Google's sync bookkeeping. The card kept its own hand-listed
// skip set, which knew `businessStatus` but not the two fields beside it.
//
// Derived from SYNC_INTERNAL_FIELDS now, and asserted from it too — a new
// bookkeeping key added there must never need a second edit here to stay
// hidden, because the second edit is the one that gets forgotten.
describe('the diff hides sync bookkeeping, all of it', () => {
  for (const key of SYNC_INTERNAL_FIELDS.filter((k) => k !== SHOWN_WHEN_CONFIGURED && k !== SHOWN_WHEN_PROPOSED && k !== MENU_LINK_PROPOSED)) {
    it(`never shows ${key}`, () => {
      renderDiff({ key, type: 'text' }, 'INTERNAL_BEFORE', 'INTERNAL_AFTER')
      expect(screen.queryByText('INTERNAL_BEFORE')).not.toBeInTheDocument()
      expect(screen.queryByText('INTERNAL_AFTER')).not.toBeInTheDocument()
    })
  }

  // The one exception, and the reason the skip set can't just be the whole
  // list: some categories configure this as a real, editable "Description".
  it('still shows googleDescription, which some categories offer as real content', () => {
    renderDiff({ key: SHOWN_WHEN_CONFIGURED, type: 'text' }, 'Old blurb', 'New blurb')
    expect(screen.getByText('New blurb')).toBeInTheDocument()
  })
})

// Oct 17: anyone can suggest a food place's menu link in Edit listing
// (menuLink.ts). It isn't one of the category's fields, so it reaches the
// card as a key left over, and is shown under its own name; an edit that
// doesn't carry one keeps the stored link, so it isn't shown as taken off.
describe('a food place’s menu link', () => {
  function renderMenuEdit(before: Record<string, unknown>, after: Record<string, unknown>) {
    const category = makeCategory({
      id: 'restaurant',
      detailFields: [{ key: 'dishes', label: 'Main dishes', type: 'tags', showCountInHeader: true, countLabel: 'dish' } as CategoryField],
    })
    const submission = {
      id: 's1',
      operation: 'update',
      target_type: 'listing',
      target_id: 'r1',
      payload: { category: 'restaurant', name: 'Place', details: after },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      current: { id: 'r1', category: 'restaurant', name: 'Place', details: before } as unknown as ResourceRow,
    } as unknown as EnrichedSubmission
    return render(<SubmissionCard submission={submission} categoriesById={new Map([['restaurant', category]])} />)
  }

  it('shows a suggested link as a change, under "Menu link"', () => {
    const { container } = renderMenuEdit({ dishes: ['Falafel'], menuUrl: 'https://old.example/menu' }, { dishes: ['Falafel'], menuUrl: 'https://new.example/menu' })
    expect(screen.getByText('Menu link')).toBeInTheDocument()
    expect(container.textContent).toContain('https://old.example/menu')
    expect(container.textContent).toContain('https://new.example/menu')
  })

  it('an edit without a link doesn’t read as taking it off', () => {
    renderMenuEdit({ dishes: ['Falafel'], menuUrl: 'https://old.example/menu' }, { dishes: ['Falafel', 'Shawarma'] })
    expect(screen.queryByText('Menu link')).not.toBeInTheDocument()
  })
})

// The one internal a submission can still set — read off the Google place
// picked in the form — so the one a forged request would reach for to mark a
// listing closed. Hidden, a moderator approved it blind.
describe('the diff shows a proposed businessStatus', () => {
  function renderStatusDiff(before: Record<string, unknown>, after: Record<string, unknown>) {
    const category = makeCategory({ id: 'grocery', detailFields: [{ key: 'note', type: 'text', label: 'Note' }] })
    const submission = {
      id: 's1',
      operation: 'update',
      target_type: 'listing',
      target_id: 'r1',
      payload: { category: 'grocery', name: 'Place', details: { note: 'new', ...after } },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      current: { id: 'r1', category: 'grocery', name: 'Place', details: { note: 'old', ...before } },
    } as unknown as EnrichedSubmission
    return render(<SubmissionCard submission={submission} categoriesById={new Map([['grocery', category]])} />)
  }

  it('as a change, in words, when an edit carries one', () => {
    renderStatusDiff({ businessStatus: 'OPERATIONAL' }, { businessStatus: 'CLOSED_PERMANENTLY' })
    expect(screen.getByText('Business status (from Google)')).toBeInTheDocument()
    expect(screen.getByText('Open')).toHaveClass('line-through')
    expect(screen.getByText('Permanently closed')).toHaveClass('text-green-700')
  })

  // Approval keeps the stored status when an edit doesn't carry one, so
  // "Open → —" would report a change that never happens.
  it('not at all when the edit leaves it out', () => {
    renderStatusDiff({ businessStatus: 'OPERATIONAL' }, {})
    expect(screen.queryByText('Business status (from Google)')).not.toBeInTheDocument()
  })
})

// Reported from the real queue: Mekor Habracha has ten minyanim, one Kabbalas
// Shabbos time gained a "(not after 7:00 PM)" clamp, and the card struck
// through all ten in red and repeated all ten in green. Twenty lines to read
// to find one changed word.
describe('a multi-line field marks only the lines that changed', () => {
  const many: Minyan[] = [
    { id: 'a', tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:45am' },
    { id: 'b', tefillah: 'shacharis', days: ['sun'], time: '8:30am' },
    { id: 'c', tefillah: 'kabbalas_shabbos', days: ['fri'], time: 'At Candle Lighting', anchor: 'candle_lighting', offsetMinutes: 0 },
    { id: 'd', tefillah: 'mincha', days: ['sat'], time: '12:20pm' },
  ]
  // The exact edit from the report: a clamp added to one row.
  const clamped: Minyan[] = many.map((m) =>
    m.id === 'c'
      ? { ...m, notAfter: '19:00', time: formatAnchorRule('candle_lighting', 0, { notAfter: '19:00' }) }
      : m,
  )

  function lineClasses(text: RegExp): string {
    return screen.getByText(text).className
  }

  it('strikes through only the line that was replaced', () => {
    renderDiff({ key: 'davening', type: 'minyanim' }, many, clamped)
    expect(lineClasses(/^Kabbalas Shabbos.*At Candle Lighting$/)).toContain('line-through')
    expect(lineClasses(/^Kabbalas Shabbos.*not after 7:00 PM/)).toContain('text-green-700')
  })

  it('leaves the untouched minyanim as plain context, neither red nor green', () => {
    renderDiff({ key: 'davening', type: 'minyanim' }, many, clamped)
    for (const untouched of [/^Shacharis.*6:45am$/, /^Shacharis.*8:30am$/, /^Mincha.*12:20pm$/]) {
      const cls = lineClasses(untouched)
      expect(cls).not.toContain('line-through')
      expect(cls).not.toContain('text-green-700')
    }
  })

  it('shows each untouched minyan once, not twice', () => {
    renderDiff({ key: 'davening', type: 'minyanim' }, many, clamped)
    // The old rendering repeated every line — once struck through, once in
    // green — which is what made a ten-minyan edit unreadable.
    expect(screen.getAllByText(/^Mincha.*12:20pm$/)).toHaveLength(1)
  })
})

// ── A list of contacts (Oct 6: a hospital's liaisons, pantries, rides) ──────
// Every part of an entry is classified: adding one to ContactEntry is a
// compile error until someone decides how a moderator sees it.
const CONTACT_FIELD_VISIBILITY: Record<keyof ContactEntry, 'shown'> = {
  name: 'shown',
  who: 'shown',
  phones: 'shown',
  email: 'shown',
  web: 'shown',
  note: 'shown',
  from: 'shown',
}

describe('moderation queue — every part of a contact a moderator should see', () => {
  const base: ContactEntry = { name: 'Chai Lifeline', who: 'Mrs. Gorelick', phones: ['732-719-1700'], email: 'a@chai.org', web: 'chailifeline.org', note: 'Call first.', from: 'Monsey' }
  const changed: Record<keyof ContactEntry, Partial<ContactEntry>> = {
    name: { name: 'Chai Lifeline NJ/PA' },
    who: { who: 'Mr. Brodsky' },
    phones: { phones: ['732-719-1700', '908-770-5145'] },
    email: { email: 'b@chai.org' },
    web: { web: 'chailifeline.org/pa' },
    note: { note: 'Call before coming.' },
    from: { from: 'Boro Park' },
  }
  for (const key of Object.keys(CONTACT_FIELD_VISIBILITY) as (keyof ContactEntry)[]) {
    it(`surfaces a change to ${key}`, () => {
      renderDiff({ key: 'rides', type: 'contacts', entryFrom: true }, [base], [{ ...base, ...changed[key] }])
      expect(diffText()).toContain('→')
    })
  }

  it('reads each entry as a line, never as raw data', () => {
    renderDiff({ key: 'rides', type: 'contacts', entryFrom: true }, [], [base])
    const text = diffText()
    expect(text).toContain('From Monsey: Chai Lifeline · Mrs. Gorelick · (732) 719-1700 · a@chai.org · chailifeline.org · Call first.')
    expect(text).not.toContain('[object Object]')
    expect(text).not.toContain('{')
  })

  it('marks only the entry that changed, the others plain context', () => {
    const others: ContactEntry[] = [{ name: 'Naomi Gorelick', phones: ['908-770-5145'] }, { name: 'Heshy Horovitz', phones: ['732-810-7700'] }]
    renderDiff({ key: 'call', type: 'contacts' }, [base, ...others], [{ ...base, phones: ['732-719-1760'] }, ...others])
    expect(screen.getByText(/^From Monsey: Chai Lifeline .*1700/).className).toContain('line-through')
    expect(screen.getByText(/^From Monsey: Chai Lifeline .*1760/).className).toContain('text-green-700')
    for (const untouched of [/^Naomi Gorelick/, /^Heshy Horovitz/]) {
      expect(screen.getAllByText(untouched)).toHaveLength(1)
      expect(screen.getByText(untouched).className).not.toContain('line-through')
    }
  })
})

// ── A shul's special schedules (step 4) ──────────────────────────────────────
// Stored beside its minyanim field ("<key>_schedules"), not as a field of
// their own, so the FieldType guard above can't see them. Every property of
// a schedule and of its times is classified here instead: adding one is a
// compile error until someone decides how a moderator sees it.
const SCHEDULE_FIELD_VISIBILITY: Record<keyof SpecialSchedule | keyof ScheduleMinyan, 'shown' | 'deliberately-hidden'> = {
  name: 'shown',
  from: 'shown',
  to: 'shown',
  mode: 'shown',
  minyanim: 'shown',
  tefillah: 'shown',
  on: 'shown',
  time: 'shown',
  notes: 'shown',
  season: 'shown',
  // Read off the shul's calendar onto a dated time (Oct 22).
  joinLink: 'shown',
  // Read off a newsletter's "held when there is sufficient interest" onto
  // a week's minyan (Oct 23).
  signUp: 'shown',
  // A calendar's week that is the shul's whole week: a day it has nothing
  // for has no minyan, or none at all that week (Oct 23). It takes the
  // usual times off, so the moderator sees it ("no minyan").
  whole: 'shown',
  // A week that speaks for Shabbos or the weekdays only leaves the other
  // half of Friday as it was (Nov 19), so the moderator sees which.
  parts: 'shown',
  // Bookkeeping, not content.
  id: 'deliberately-hidden',
  // Set by the app when a week's times are applied, never typed by anyone:
  // the schedule's name and dates already say which week it is (Oct 6).
  kind: 'deliberately-hidden',
  postedAt: 'deliberately-hidden',
  // Set by the app on a week read off the shul's website (Oct 20), never
  // typed: the suggestion itself is filed as "Their website (automated)",
  // so the moderator already sees where it came from.
  postedBy: 'deliberately-hidden',
  // As for regular minyanim: `time` carries the rule's text.
  anchor: 'deliberately-hidden',
  offsetMinutes: 'deliberately-hidden',
  notBefore: 'deliberately-hidden',
  notAfter: 'deliberately-hidden',
}

const baseSchedule: SpecialSchedule = {
  id: 's1',
  name: 'Sukkos 5787',
  from: '2026-09-26',
  to: '2026-10-04',
  mode: 'replace',
  minyanim: [{ id: 'm1', tefillah: 'shacharis', on: ['yom_tov'], time: '9:00am' }],
}
const row = baseSchedule.minyanim[0]
const SCHEDULE_CHANGES: Record<string, [SpecialSchedule, SpecialSchedule]> = {
  name: [baseSchedule, { ...baseSchedule, name: 'Sukkos (Yom Tov days)' }],
  from: [baseSchedule, { ...baseSchedule, from: '2026-09-25' }],
  to: [baseSchedule, { ...baseSchedule, to: '2026-10-05' }],
  mode: [baseSchedule, { ...baseSchedule, mode: 'add' }],
  minyanim: [baseSchedule, { ...baseSchedule, minyanim: [...baseSchedule.minyanim, { id: 'm2', tefillah: 'mincha', on: ['yom_tov'], time: '6:35pm' }] }],
  tefillah: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, tefillah: 'mincha' }] }],
  on: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, on: ['yom_tov', '2026-10-02'] }] }],
  time: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, time: '9:30am' }] }],
  notes: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, notes: 'Yizkor about 10:45' }] }],
  joinLink: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, joinLink: 'https://upenn.zoom.us/j/97084263584' }] }],
  season: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, season: 'winter' }] }],
  signUp: [baseSchedule, { ...baseSchedule, minyanim: [{ ...row, signUp: { link: 'https://chat.whatsapp.com/Mekor' } }] }],
  whole: [{ ...baseSchedule, kind: 'week' }, { ...baseSchedule, kind: 'week', whole: true }],
  parts: [{ ...baseSchedule, kind: 'week' }, { ...baseSchedule, kind: 'week', parts: ['shabbos'] }],
}

function renderScheduleDiff(before: SpecialSchedule[] | undefined, after: SpecialSchedule[]) {
  const category = makeCategory({ id: 'synagogue', detailFields: [{ key: 'minyanim', label: 'Davening Times', type: 'minyanim' }] })
  const minyanim: Minyan[] = [{ id: 'r', tefillah: 'shacharis', days: ['mon'], time: '7:00am' }]
  const current = { id: 'r1', category: 'synagogue', name: 'Shul', details: { minyanim, ...(before ? { minyanim_schedules: before } : {}) } } as unknown as ResourceRow
  const submission = {
    id: 's1',
    operation: 'update',
    target_type: 'listing',
    target_id: 'r1',
    payload: { category: 'synagogue', name: 'Shul', details: { minyanim, minyanim_schedules: after } },
    note: null,
    status: 'pending',
    submitted_by: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
    current,
  } as unknown as EnrichedSubmission
  render(<SubmissionCard submission={submission} categoriesById={new Map([['synagogue', category]])} />)
  const el = screen.getByText('Davening Times: special schedules').parentElement!
  // A schedule is several lines, shown as a line diff: what's gone struck
  // through, what's new in green (see the minyanim line diff above).
  return { text: el.textContent ?? '', marked: !!el.querySelector('.line-through, .text-green-700') || (el.textContent ?? '').includes('→') }
}

describe('moderation queue — a shul’s special schedules, every time shown', () => {
  it('a new schedule reads in full, under the times’ own label, never as raw data', () => {
    const { text } = renderScheduleDiff(undefined, [{ ...baseSchedule, minyanim: [...baseSchedule.minyanim, { id: 'm2', tefillah: 'mincha_maariv', on: ['chol_hamoed', '2026-10-02'], time: '6:30pm', notes: 'In the sukkah' }] }])
    expect(text).toContain('Sukkos 5787 · Sep 26 – Oct 4 · in place of the regular times')
    expect(text).toContain('Shacharis · Yom Tov days · 9:00am')
    expect(text).toContain('Mincha & Maariv · Chol HaMoed, Fri Oct 2 · 6:30pm · In the sukkah')
    expect(text).not.toContain('[object Object]')
    expect(text).not.toContain('minyanim_schedules')
  })

  for (const [key, visibility] of Object.entries(SCHEDULE_FIELD_VISIBILITY)) {
    if (visibility !== 'shown') continue
    it(`surfaces a change to a schedule’s ${key}`, () => {
      const pair = SCHEDULE_CHANGES[key]
      expect(pair, `add a SCHEDULE_CHANGES entry for "${key}"`).toBeDefined()
      expect(renderScheduleDiff([pair[0]], [pair[1]]).marked).toBe(true)
    })
  }

  it('an untouched schedule is unchanged', () => {
    expect(renderScheduleDiff([baseSchedule], [baseSchedule]).marked).toBe(false)
  })
})

// A fix to an eruv's listing (Oct 13): the queue shows each of its rows,
// what changes struck and replaced, so it's never approved blind.
describe('an eruv suggestion', () => {
  it('names the eruv, and shows each row it changes, before and after', () => {
    const submission = {
      id: 's9',
      operation: 'update',
      target_type: 'eruv',
      target_id: null,
      payload: { eruvId: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: 'https://centercityeruv.org', hotline: '(215) 555-0100', alertsUrl: null },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
      current: null,
      categoryLabel: 'Eruv',
      currentEruv: { name: 'Center City Eruv', covers: 'Center City.', website: 'https://www.centercityeruv.com/', hotline: null, alertsUrl: null },
    } as unknown as EnrichedSubmission
    const onOpen = () => {}
    render(<SubmissionCard submission={submission} categoriesById={new Map()} onModerate={() => {}} onOpen={onOpen} />)
    expect(screen.getByText('Center City Eruv')).toBeInTheDocument()
    expect(screen.getByText('Eruv')).toBeInTheDocument()
    const diff = screen.getByTestId('eruv-diff')
    expect(diff).toHaveTextContent('Websitehttps://www.centercityeruv.com/ → https://centercityeruv.org')
    expect(diff).toHaveTextContent('Hotline— → (215) 555-0100')
    expect(screen.getByText('https://www.centercityeruv.com/')).toHaveClass('line-through')
    // Unchanged rows read as they are, not struck.
    expect(diff).toHaveTextContent('Where it goesCenter City.')
    expect(screen.getByText('Center City.')).not.toHaveClass('line-through')
  })

  // Nov 9: a field made on the Eruv page (eruvFields.ts), named as the page
  // named it when it was sent, a choice by its label.
  it('shows each of the page’s own fields it changes, before and after', () => {
    const submission = {
      id: 's10',
      operation: 'update',
      target_type: 'eruv',
      target_id: null,
      payload: {
        eruvId: 'center-city', name: 'Center City Eruv', covers: 'Center City.', website: null, hotline: null, alertsUrl: null,
        details: { certifiedBy: 'Rabbi B', kind: 'city' },
        detailFields: [{ key: 'certifiedBy', label: 'Certified by', type: 'text' }, { key: 'kind', label: 'Kind', type: 'select', options: [{ value: 'city', label: 'City eruv' }] }],
      },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
      current: null,
      categoryLabel: 'Eruv',
      currentEruv: { name: 'Center City Eruv', covers: 'Center City.', website: null, hotline: null, alertsUrl: null, details: { certifiedBy: 'Rabbi A' } },
    } as unknown as EnrichedSubmission
    render(<SubmissionCard submission={submission} categoriesById={new Map()} onModerate={() => {}} onOpen={() => {}} />)
    const diff = screen.getByTestId('eruv-diff')
    expect(diff).toHaveTextContent('Certified byRabbi A → Rabbi B')
    expect(diff).toHaveTextContent('Kind— → City eruv')
    expect(screen.getByText('Rabbi A')).toHaveClass('line-through')
  })
})

// Nov 9: a new eruv a visitor suggests. Nothing to compare it with: the card
// lists what it gives, where its status is read from and its map included,
// so an admin sees what will be read before approving.
describe('a new eruv suggestion', () => {
  it('lists each row it gives, its own fields by the page’s names, its status and map; no diff', () => {
    const submission = {
      id: 's11',
      operation: 'create',
      target_type: 'eruv',
      target_id: null,
      payload: {
        eruvId: 'overbrook', name: 'Overbrook Eruv', covers: 'Overbrook and Wynnefield.', website: null, hotline: '(215) 555-0100', alertsUrl: null,
        details: { certifiedBy: 'Rabbi A' }, detailFields: [{ key: 'certifiedBy', label: 'Certified by', type: 'text' }],
        statusAt: 'status@overbrookeruv.org', map: 'https://overbrookeruv.org/map.kml',
      },
      note: null,
      status: 'pending',
      submitted_by: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
      reviewed_by: null,
      current: null,
      categoryLabel: 'Eruv',
      currentEruv: null,
    } as unknown as EnrichedSubmission
    render(<SubmissionCard submission={submission} categoriesById={new Map()} onModerate={() => {}} onOpen={() => {}} />)
    expect(screen.getByText('Overbrook Eruv')).toBeInTheDocument()
    const rows = [...screen.getByTestId('new-eruv').querySelectorAll('div')].map((d) => d.textContent)
    expect(rows).toEqual([
      'Where it goesOverbrook and Wynnefield.',
      'Hotline(215) 555-0100',
      'Certified byRabbi A',
      'Statusstatus@overbrookeruv.org',
      'Maphttps://overbrookeruv.org/map.kml',
    ])
    expect(screen.queryByTestId('eruv-diff')).not.toBeInTheDocument()
  })
})
