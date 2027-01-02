// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockRouter } from '@/test/nextNavigationMock'
import { renderWithProviders } from '@/test/renderWithProviders'
import type { TodoData } from '@/lib/useTodo'
import type { TodoPlace } from '@/lib/todoPlaces'
import type { CategoryConfig } from '@/lib/categories'
import TodoList, { TODO_START, TOOLS_FROM } from './TodoList'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/philly/admin',
  useSearchParams: () => new URLSearchParams(),
}))

const empty: TodoData = { submissions: [], responses: [], unmatched: [], setup: null }

function Host({ data, onOpen, categoriesById = new Map() }: { data: TodoData; onOpen: (p: TodoPlace) => void; categoriesById?: Map<string, CategoryConfig> }) {
  const [view, setView] = useState(TODO_START)
  return <TodoList data={data} categoriesById={categoriesById} view={view} onView={setView} onOpen={onOpen} />
}
const show = (data: TodoData, onOpen: (p: TodoPlace) => void = () => {}, categoriesById?: Map<string, CategoryConfig>) =>
  renderWithProviders(<Host data={data} onOpen={onOpen} categoriesById={categoriesById} />, { community: { slug: 'philly' } })
// Enough waiting for the search and the filters to show; rowNames leaves
// these out.
const more = Array.from({ length: TOOLS_FROM }, (_, i) => ({ id: `more-${i}`, name: `More ${i}`, kind: 'Zmanim', line: 'Closed, says Google' }))
const rowNames = () => screen.getAllByRole('button', { name: /^Open / }).map((b) => b.getAttribute('aria-label')).filter((n) => !n?.startsWith('Open More '))

afterEach(cleanup)

// The "one tap per place" boards (Nov 2): a row per place, what's waiting
// there in one grey line, no boxes by kind.
describe('To do, a row per place', () => {
  it('puts everything waiting at a place in its one row, and opens the place', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    show(
      {
        ...empty,
        waiting: [{ id: 'r', name: 'Rita’s', kind: 'Food', line: 'Closed, says Google' }],
        notRead: [{ id: 'r', name: 'Rita’s', line: 'Website didn’t load' }],
        responses: [{ id: 'f', title: 'Feedback', line: 'this website is cool', createdAt: '2026-11-01T12:00:00Z' }],
      },
      onOpen,
    )
    expect(rowNames()).toEqual(['Open The site, Feedback · “this website is cool”', 'Open Rita’s'])
    expect(screen.getByRole('button', { name: 'Open Rita’s' })).toHaveTextContent('Closed, says Google · Website didn’t load')
    expect(screen.queryByRole('region', { name: /Not being read|Changes/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Open Rita’s' }))
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ key: 'r', name: 'Rita’s' }))
  })

  it('finds a place by name, and the filter keeps only places with that kind waiting', async () => {
    const user = userEvent.setup()
    show({
      ...empty,
      waiting: [{ id: 'r', name: 'Rita’s', kind: 'Food', line: 'Closed, says Google' }, ...more],
      notRead: [{ id: 'b', name: 'Bnai Abraham', line: 'Their email came 3 weeks ago' }],
      unmatched: [{ id: 'n', name: 'New Deli', category: 'food' }],
    })
    await user.type(screen.getByLabelText('Find a place by name'), 'deli')
    expect(rowNames()).toEqual(['Open New Deli'])
    await user.clear(screen.getByLabelText('Find a place by name'))
    await user.click(screen.getByRole('button', { name: /^Show/ }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: /Broken checks/ }))
    expect(rowNames()).toEqual(['Open Bnai Abraham', 'Open New Deli'])
    // All again.
    await user.click(screen.getByRole('menuitemcheckbox', { name: /^All/ }))
    expect(rowNames()).toHaveLength(3)
  })

  // K1Sort, H2Open: the menus name what's chosen, and the filter ticks.
  it('names what the menus have chosen, and ticks each filter picked', async () => {
    const user = userEvent.setup()
    show({ ...empty, waiting: more, notRead: [{ id: 'z', name: 'Zeke’s', line: 'Website didn’t load' }] })
    expect(screen.getByRole('button', { name: /^Show/ })).toHaveTextContent('All')
    expect(screen.getByRole('button', { name: /^Sort/ })).toHaveTextContent('Newest first')
    // Where it starts isn't lit as a choice (the user, Nov 4: Newest first
    // "highlights blue rather than having newest first be the natural
    // starting view").
    expect(screen.getByRole('button', { name: /^Sort/ })).not.toHaveClass('bg-blue-50')
    expect(screen.getByRole('button', { name: /^Show/ })).not.toHaveClass('bg-blue-50')
    await user.click(screen.getByRole('button', { name: /^Show/ }))
    expect(screen.getByRole('menuitemcheckbox', { name: `All (${TOOLS_FROM + 1})` })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('menuitemcheckbox', { name: /Broken checks/ }))
    expect(screen.getByRole('menuitemcheckbox', { name: `All (${TOOLS_FROM + 1})` })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('button', { name: /^Show/ })).toHaveTextContent('Broken checks')
  })

  // The user, Nov 2: a Category menu, as Places has, listing only the
  // categories something waits in.
  it('narrows to one category', async () => {
    const user = userEvent.setup()
    const cat = (id: string, pluralLabel: string) => [id, { id, pluralLabel } as unknown as CategoryConfig] as const
    show(
      {
        ...empty,
        waiting: more,
        unmatched: [
          { id: 'n', name: 'New Deli', category: 'food' },
          { id: 'b', name: 'Bnai Abraham', category: 'synagogue' },
          { id: 'm', name: 'Mike’s Chicken', category: 'food' },
        ],
      },
      undefined,
      new Map([cat('food', 'Food'), cat('synagogue', 'Synagogues'), cat('mikvah', 'Mikvahs')]),
    )
    await user.click(screen.getByRole('button', { name: /^Category/ }))
    expect(screen.queryByRole('menuitemradio', { name: /Mikvahs/ })).toBeNull()
    await user.click(screen.getByRole('menuitemradio', { name: 'Food (2)' }))
    expect(rowNames()).toEqual(['Open Mike’s Chicken', 'Open New Deli'])
    expect(screen.getByRole('button', { name: /^Category/ })).toHaveTextContent('Food')
  })

  // The user, Nov 4: "only show what's available", as the other menus do.
  it('lists only the categories under what the search and Show leave, with how many', async () => {
    const user = userEvent.setup()
    const cat = (id: string, pluralLabel: string) => [id, { id, pluralLabel } as unknown as CategoryConfig] as const
    show(
      { ...empty, waiting: more, unmatched: [{ id: 'n', name: 'New Deli', category: 'food' }, { id: 'b', name: 'Bnai Abraham', category: 'synagogue' }, { id: 'm', name: 'Mike’s Chicken', category: 'food' }] },
      undefined,
      new Map([cat('food', 'Food'), cat('synagogue', 'Synagogues')]),
    )
    await user.type(screen.getByLabelText('Find a place by name'), 'bnai')
    await user.click(screen.getByRole('button', { name: /^Category/ }))
    expect(screen.getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual(['All categories', 'Synagogues (1)'])
  })

  // Page E, board 2 (Jan 2): a short list has nothing over it.
  it('shows the search and the filters only with more than ten waiting, or one in use', () => {
    const tools = () => [screen.queryByLabelText('Find a place by name'), screen.queryByRole('button', { name: /^Show/ })].map(Boolean)
    show({ ...empty, waiting: more })
    expect(tools()).toEqual([false, false])
    cleanup()
    show({ ...empty, waiting: more, notRead: [{ id: 'z', name: 'Zeke’s', line: 'Website didn’t load' }] })
    expect(tools()).toEqual([true, true])
    cleanup()
    // Opened by a link already narrowed: it can be undone.
    renderWithProviders(<TodoList data={{ ...empty, waiting: more.slice(0, 2) }} categoriesById={new Map()} view={{ ...TODO_START, filters: ['broken'] as never }} onView={() => {}} onOpen={() => {}} />, { community: { slug: 'philly' } })
    expect(tools()).toEqual([true, true])
  })

  it('sorts by name', async () => {
    const user = userEvent.setup()
    show({ ...empty, waiting: more, notRead: [{ id: 'z', name: 'Zeke’s', line: 'Website didn’t load' }, { id: 'a', name: 'Abe’s', line: 'Website didn’t load' }] })
    await user.click(screen.getByRole('button', { name: /^Sort/ }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Name' }))
    expect(rowNames()).toEqual(['Open Abe’s', 'Open Zeke’s'])
  })

  // N6Desk: beside an open place, the open one is marked in the list.
  it('marks the place open beside it', () => {
    const data = { ...empty, notRead: [{ id: 'r', name: 'Rita’s', line: 'Website didn’t load' }, { id: 'g', name: 'Giant', line: 'Website didn’t load' }] }
    renderWithProviders(<TodoList data={data} categoriesById={new Map()} view={TODO_START} onView={() => {}} onOpen={() => {}} openKey="r" />, { community: { slug: 'philly' } })
    expect(screen.getByRole('button', { name: 'Open Rita’s' }).closest('[aria-current]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Open Giant' }).closest('[aria-current]')).toBeNull()
  })

  it('with nothing waiting, says so', () => {
    show(empty)
    expect(screen.getByText('Nothing to do')).toBeTruthy()
    expect(screen.getByText('Every place was read this morning')).toBeTruthy()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})
