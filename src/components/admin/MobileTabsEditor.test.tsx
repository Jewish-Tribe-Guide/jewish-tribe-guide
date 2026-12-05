// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import type { MobileTabConfig } from '@/lib/siteSettings'
import MobileTabsEditor from './MobileTabsEditor'

// The phone's tabs as rows that open, dragged into order (note 28). The
// dragging itself needs layout: e2e-admin-write/drag.spec.ts.

const TABS: MobileTabConfig[] = [
  { id: 't1', label: 'Home', target: 'categories' },
  { id: 't2', label: 'Map', target: 'map' },
  { id: 't3', label: 'You', target: 'you' },
]
const grocery = makeCategory({ id: 'grocery', pluralLabel: 'Grocery Stores' })

function Harness({ initial, onChange }: { initial: MobileTabConfig[]; onChange?: (t: MobileTabConfig[]) => void }) {
  const [tabs, setTabs] = useState(initial)
  return (
    <MobileTabsEditor
      tabs={tabs}
      onChange={(t) => {
        setTabs(t)
        onChange?.(t)
      }}
    />
  )
}
const show = (initial = TABS, onChange?: (t: MobileTabConfig[]) => void) =>
  renderWithProviders(<Harness initial={initial} onChange={onChange} />, { content: { categories: [grocery] } })

afterEach(() => cleanup())

describe('MobileTabsEditor', () => {
  it('is one row per tab, saying what it opens, with no arrows', () => {
    show()
    expect(screen.getByRole('button', { name: 'Map' })).toHaveAccessibleDescription('Opens the Map')
    expect(screen.getByRole('button', { name: 'You' })).toHaveAccessibleDescription('Opens You')
    expect(screen.getAllByRole('button', { name: /^Move / })).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /earlier|later/ })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  // The name is edited in the row (the user, Nov 4).
  // Opens like a tab on a computer (the user, Nov 4: "Why would this work
  // differently than the You tab"): its link inside, with an ×.
  it('a row opens to its link, which its × takes out, leaving Add a link', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    show(TABS, onChange)
    await user.click(screen.getByRole('button', { name: 'Map' }))
    // Only the link's ×: a tab with its link in has no X (the user, Nov 10).
    expect(screen.getAllByRole('button', { name: 'Take Map off' })).toHaveLength(1)
    expect(screen.queryByLabelText('Add a link')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Take Map off' }))
    expect(onChange).toHaveBeenLastCalledWith([TABS[0], { ...TABS[1], target: '' }, TABS[2]])
    // As a box's "Add a field" is: a row across the foot.
    expect(screen.getByLabelText('Add a link').closest('label')).toHaveClass('pl-10', 'w-full')
    await user.selectOptions(screen.getByLabelText('Add a link'), 'browse')
    expect(onChange).toHaveBeenLastCalledWith([TABS[0], { ...TABS[1], target: 'browse' }, TABS[2]])
  })

  it('an empty tab says nothing under its name, and comes off by its X', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    show([TABS[0], { ...TABS[1], target: '' }], onChange)
    expect(screen.getByRole('button', { name: 'Map' })).toHaveAccessibleDescription('')
    await user.click(screen.getByRole('button', { name: 'Take Map off' }))
    expect(onChange).toHaveBeenLastCalledWith([TABS[0]])
  })

  it('a row opens to its name in the row and what it opens; emptied, its X takes it off', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    show(TABS, onChange)
    await user.click(screen.getByRole('button', { name: 'Map' }))
    // Where it goes is its line, closed; open, nothing asks it again.
    expect(screen.queryByLabelText('Opens')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Rename Map' }))
    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.type(name, 'Find')
    expect(screen.getByRole('button', { name: 'Find' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('button', { name: 'Take it off' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Take Find off' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Take Map off' }))
    await user.click(screen.getByRole('button', { name: 'Take Find off' }))
    expect(onChange).toHaveBeenLastCalledWith([TABS[0], TABS[2]])
  })

  it('moves a tab by its handle with the arrow keys', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    show(TABS, onChange)
    screen.getByRole('button', { name: 'Move You' }).focus()
    await user.keyboard('{ArrowUp}')
    expect(onChange).toHaveBeenLastCalledWith([TABS[0], TABS[2], TABS[1]])
  })

  it('+ Add a tab adds one named after where it goes, and opens it; five at most', async () => {
    const user = userEvent.setup()
    show()
    // Dashed and as wide as the list, as "+ Add a box" is (the user, Nov 10).
    expect(screen.getByLabelText('Add a tab').closest('label')).toHaveClass('border-dashed', 'w-full')
    await user.selectOptions(screen.getByLabelText('Add a tab'), 'grocery')
    expect(screen.getByRole('button', { name: 'Grocery Stores' })).toHaveAttribute('aria-expanded', 'true')
    await user.selectOptions(screen.getByLabelText('Add a tab'), 'feedback')
    expect(screen.queryByLabelText('Add a tab')).toBeNull()
    expect(screen.getByText(/Five tabs at most/)).toBeInTheDocument()
  })

  // What changed is held back, but can be a tab to see it (Nov 15). A
  // built-in screen is named as the site calls it, not as the picker
  // describes it: "What changed", not "What changed (held back…)".
  it('What changed can be added, named as the site calls it', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(<MobileTabsEditor tabs={[]} onChange={onChange} />)
    await user.selectOptions(screen.getByLabelText('Add a tab'), 'changes')
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ label: 'What changed', target: 'changes' })])
  })

  // A tab to Events is what turns events on (Dec 5).
  it('Events can be added, named as the site calls it', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    renderWithProviders(<MobileTabsEditor tabs={[]} onChange={onChange} />)
    expect(screen.getByRole('option', { name: 'Events (turns events on)' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Add a tab'), 'events')
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ label: 'Events', target: 'events' })])
  })
})
