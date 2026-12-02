// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CategoryField } from '@/lib/categories'
import { fieldBoxes, type FieldPage } from '@/lib/fieldBoxes'
import type { ListingParts } from '@/lib/listingParts'
import FieldBoxes from './FieldBoxes'

afterEach(cleanup)

// Item 67 (Nov 9's partners): a certificate's link comes with Kosher
// Certification, switched on that field's screen. The Add list showed it
// so; the page's own field list still had it as a row of its own.

const fields: CategoryField[] = [
  { key: 'hours', type: 'hours', label: 'Hours', renderAs: 'row' },
  { key: 'kosherCert', type: 'select', label: 'Kosher Certification', renderAs: 'row', options: [{ label: 'OU', value: 'OU' }] },
  { key: 'kosherCertUrl', type: 'url', label: 'Kosher Certification URL', renderAs: 'row' },
  { key: 'menu', type: 'url', label: 'Menu', renderAs: 'row' },
]
const page: FieldPage = { fields, hasAddress: false, hasPhone: false }
const parts: ListingParts = { main: { title: 'Details', fields: ['hours', 'kosherCert', 'kosherCertUrl', 'menu'] } }

function show(onChange = vi.fn()) {
  render(
    <FieldBoxes
      page={page}
      boxes={fieldBoxes(page, parts)}
      parts={parts}
      freshId={null}
      onChange={onChange}
      onRename={() => {}}
      onRemoveBox={() => {}}
      onAddField={() => {}}
      onShowField={() => {}}
      onRemoveRow={() => {}}
    />,
  )
  return onChange
}

describe('FieldBoxes', () => {
  it('lists a partner with its field, not as a row of its own', () => {
    show()
    expect(screen.getByRole('button', { name: 'Kosher Certification, Watched' })).toBeTruthy()
    expect(screen.queryByText('Kosher Certification URL')).toBeNull()
  })

  it('keeps the partner right after its field when the field moves', () => {
    const onChange = show()
    const handle = screen.getByRole('button', { name: 'Move Kosher Certification' })
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    fireEvent.keyDown(handle, { key: 'Enter' })
    const moved = onChange.mock.calls.at(-1)
    const main = (moved?.[0] as ListingParts | undefined)?.main?.fields
    const order = moved?.[1] as string[] | null | undefined
    const said = main && main.join() !== parts.main!.fields.join() ? main : order
    expect(said).toEqual(expect.arrayContaining(['kosherCert', 'kosherCertUrl']))
    expect(said!.indexOf('kosherCertUrl')).toBe(said!.indexOf('kosherCert') + 1)
    expect(said!.indexOf('kosherCert')).toBeLessThan(said!.indexOf('hours'))
  })
})

// Board H4b, changed Dec 1 (the user: "a tag that says watch instead of
// that whole green line"): a row a watch keeps current is tagged Watched,
// and where from is on the field's own screen. No line under the name.
const tagsOn = () =>
  Object.fromEntries(
    [...document.querySelectorAll('[data-row-name]')].map((n) => [n.textContent, [...n.parentElement!.querySelectorAll('[data-row-tag]')].map((t) => t.textContent)]),
  )
describe('a row a watch keeps current is tagged Watched', () => {
  it('Status, Boundary and the phone are; Where it goes isn’t; no line under the name', () => {
    const eruvFields: CategoryField[] = [
      { key: 'status', type: 'eruvStatus', label: 'Status', renderAs: 'row' },
      { key: 'goes', type: 'textarea', label: 'Where it goes', renderAs: 'row' },
      { key: 'line', type: 'mapLine', label: 'Boundary', renderAs: 'row' },
    ]
    const p: FieldPage = { fields: eruvFields, hasAddress: true, hasPhone: true }
    const ps: ListingParts = { main: { title: 'Details', fields: ['status', 'goes', 'line'] } }
    render(<FieldBoxes page={p} boxes={fieldBoxes(p, ps)} parts={ps} freshId={null} onChange={() => {}} onRename={() => {}} onRemoveBox={() => {}} onAddField={() => {}} onShowField={() => {}} onRemoveRow={() => {}} />)
    expect(tagsOn()).toMatchObject({ Status: ['Watched'], 'Where it goes': [], Boundary: ['Watched'], Phone: ['Watched'], Address: [] })
    expect(screen.queryByTestId('kept-current')).toBeNull()
    expect(screen.queryByText(/each night|Not checked/)).toBeNull()
  })
})

// Dec 1, the user: "you still can't add a field to status and boundary
// boxes". They're the listing's first and last boxes, fixed in place, but
// a field can still be added to each, which makes it one of the admin's.
describe('the Status and Boundary boxes', () => {
  it('each has its own Add a field', () => {
    const eruvFields: CategoryField[] = [
      { key: 'status', type: 'eruvStatus', label: 'Status', renderAs: 'row' },
      { key: 'goes', type: 'textarea', label: 'Where it goes', renderAs: 'row' },
      { key: 'line', type: 'mapLine', label: 'Boundary', renderAs: 'row' },
    ]
    const p: FieldPage = { fields: eruvFields, hasAddress: false, hasPhone: false }
    const onAddField = vi.fn()
    const boxes = fieldBoxes(p, {})
    render(<FieldBoxes page={p} boxes={boxes} parts={{}} freshId={null} onChange={() => {}} onRename={() => {}} onRemoveBox={() => {}} onAddField={onAddField} onShowField={() => {}} onRemoveRow={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add a field to Status' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add a field to Boundary' }))
    expect(onAddField.mock.calls.map((c) => c[0])).toEqual(['status', 'map'])
  })
})

// Board J2: the tag follows the page's switches. A field stays Watched
// while any of its sources is on, and loses the tag with all of them off.
describe('a field’s Watched tag follows its page’s switches', () => {
  it('stays with one list off, and goes with every source off', () => {
    const hechsher = { key: 'kosherCert', label: 'Kosher Certification', type: 'select' as const, options: [], watchOff: ['kosher:kcl'] }
    const notes = { key: 'notes', label: 'Opening hours', type: 'hours' as const, watchOff: ['google', 'site'] }
    const p: FieldPage = { fields: [hechsher, notes], hasAddress: true, hasPhone: false }
    const ps: ListingParts = { main: { title: 'Details', fields: ['kosherCert', 'notes'] } }
    render(<FieldBoxes page={p} boxes={fieldBoxes(p, ps)} parts={ps} freshId={null} onChange={() => {}} onRename={() => {}} onRemoveBox={() => {}} onAddField={() => {}} onShowField={() => {}} onRemoveRow={() => {}} />)
    expect(tagsOn()['Kosher Certification']).toContain('Watched')
    expect(tagsOn()['Opening hours']).not.toContain('Watched')
  })
})

// Dec 2, the user: "should we keep that under the name tag? I see that we
// already have before it's open on that screen". Before it's opened shows
// the card's lines, so a row says only Filter and Watched.
describe('a row has no Under the name tag', () => {
  it('a field under the name, in the filter, is tagged Filter alone', () => {
    const fields: CategoryField[] = [
      { key: 's', label: 'Short Description', type: 'text', showInHeader: true },
      { key: 't', label: 'Food Type', type: 'select', options: [], renderAs: 'badge', filterable: true },
    ]
    const p: FieldPage = { fields, hasAddress: false, hasPhone: false }
    const ps: ListingParts = { main: { title: 'Details', fields: ['s', 't'] } }
    render(<FieldBoxes page={p} boxes={fieldBoxes(p, ps)} parts={ps} freshId={null} onChange={() => {}} onRename={() => {}} onRemoveBox={() => {}} onAddField={() => {}} onShowField={() => {}} onRemoveRow={() => {}} />)
    expect(tagsOn()).toMatchObject({ 'Short Description': [], 'Food Type': ['Filter'] })
  })
})
