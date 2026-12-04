// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BIKUR_CHOLIM_FIELD } from '@/lib/categories'
import type { ContactEntry } from '@/lib/contacts'
import type { DirectoryResource } from '@/types'
import { BoxField } from './FieldsBox'
import ContactsEditor from './ContactsEditor'

// The one bikur cholim field on screen (Dec 1, tracker 111): the listing's
// box (K1), To do's marks (K2) and the editor's sections (K3).

afterEach(cleanup)

const ENTRIES: ContactEntry[] = [
  { name: 'Eighth Floor', section: 'pantry', source: 'Refuah', phones: ['2158058668'] },
  { name: 'Wheelchair Gemach', section: 'medical_equipment', source: 'Refuah' },
  { name: 'Bikur Cholim of Philadelphia', section: 'liaisons', source: 'Refuah' },
  { name: 'Chai House', section: 'accommodations' },
]

describe('the listing’s box (K1)', () => {
  it('goes under section headings, Who to call first, a new kind named, and no count', () => {
    const item = { id: 'h', name: 'HUP', bikur_cholim: ENTRIES } as unknown as DirectoryResource
    render(<BoxField field={BIKUR_CHOLIM_FIELD} item={item} />)
    const sections = screen.getAllByTestId('contact-section')
    expect(sections.map((s) => s.querySelector('p')?.textContent)).toEqual(['Who to call', 'Pantry', 'A place to stay', 'Medical Equipment'])
    expect(within(sections[1]).getByText('Eighth Floor')).toBeTruthy()
    expect(screen.queryByText(/^\d+$/)).toBeNull()
  })
})

function Editor({ was, start = ENTRIES }: { was?: unknown; start?: ContactEntry[] }) {
  const [value, setValue] = useState<ContactEntry[]>(start)
  return (
    <>
      <ContactsEditor field={BIKUR_CHOLIM_FIELD} value={value} onChange={setValue} onStep={() => {}} place="HUP" was={was} />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </>
  )
}

describe('the editor (K3)', () => {
  it('shows each section with how many and where they came from', () => {
    render(<Editor />)
    const sections = screen.getAllByTestId('contact-section')
    expect(sections).toHaveLength(4)
    expect(within(sections[2]).getByText('1 · added by hand')).toBeTruthy()
    expect(within(sections[1]).getByText('1 · from Refuah')).toBeTruthy()
  })

  it('Add an entry asks which section, and Done waits for one', async () => {
    const user = userEvent.setup()
    render(<Editor />)
    await user.click(screen.getByRole('button', { name: /Add an entry/ }))
    const done = screen.getByRole('button', { name: 'Done' })
    expect((done as HTMLButtonElement).disabled).toBe(true)
    await user.selectOptions(screen.getByRole('combobox'), '__new')
    await user.type(screen.getByLabelText('New section’s name'), 'Medical equipment')
    await user.type(screen.getByLabelText('Name'), 'Oxygen gemach')
    await user.click(done)
    const saved = JSON.parse(screen.getByTestId('value').textContent!) as ContactEntry[]
    expect(saved.at(-1)).toEqual({ name: 'Oxygen gemach', section: 'medical_equipment' })
  })
})

describe('To do’s marks (K2)', () => {
  it('a section the change starts says New; one gone is struck through; one added by hand stays', () => {
    const was = [
      ...ENTRIES.filter((e) => e.section !== 'medical_equipment'),
      { name: 'Old Pantry', section: 'pantry', source: 'Refuah' },
    ]
    render(<Editor was={was} />)
    const sections = screen.getAllByTestId('contact-section')
    const fresh = sections.find((s) => s.textContent?.includes('Medical Equipment'))!
    expect(within(fresh).getByText('New')).toBeTruthy()
    const gone = screen.getByTestId('contact-gone')
    expect(gone.textContent).toContain('Old Pantry')
    expect(gone.textContent).toContain('No longer on Refuah')
    // T3c: tagged Taken off, red, like a minyan or a dish.
    expect(gone.querySelector('[data-mark-tag]')?.getAttribute('data-mark-tag')).toBe('Taken off')
    expect(gone.closest('.bg-red-50')).not.toBeNull()
    expect(screen.getAllByText('Not from Refuah · stays')).toHaveLength(1)
  })
})
