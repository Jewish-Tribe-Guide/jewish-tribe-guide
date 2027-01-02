'use client'

import type { CategoryConfig } from '@/lib/categories'
import { shortDay } from '@/lib/todo'
import type { TodoData } from '@/lib/useTodo'
import { placeLine, shownPlaces, todoPlaces, type TodoFilter, type TodoPlace, type TodoSort } from '@/lib/todoPlaces'
import { setupLeft } from '@/lib/setup'
import { AdminEmpty, AdminMenu, SearchBox } from './AdminUI'
import { AdminList, ListRow } from './AdminList'
import SetupChecklist from './SetupChecklist'

// To do's one list, a row per place (the "one tap per place" boards,
// approved Nov 2): the place, the oldest thing waiting there dated small,
// and what's waiting in a grey line. A tap opens the place on its first
// thing (TodoPlaceScreen). Above it, a search by name, a filter by kind
// that also picks where a place opens, and a sort. A guide not yet set up
// has its checklist first (step 6, board "Setup").

const FILTERS: { value: TodoFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'changes', label: 'Changes' },
  { value: 'new', label: 'New places' },
  { value: 'broken', label: 'Broken checks' },
  { value: 'feedback', label: 'Feedback' },
]
const SORTS: { value: TodoSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name' },
]

/** `category`: a category's id, or '' for all of them. */
export type TodoView = { query: string; filters: TodoFilter[]; category: string; sort: TodoSort }

/** More waiting than this, and the search and the filters show over the
 *  list; with fewer, the list is its own answer (page E, board 2, has
 *  none). One already narrowing it always shows, so it can be undone. */
export const TOOLS_FROM = 10

/** Where To do starts: everything, newest first (the user, Nov 4), so a
 *  place read again, dated today, comes up top. */
export const TODO_START: TodoView = { query: '', filters: [], category: '', sort: 'newest' }

export default function TodoList({
  data,
  categoriesById,
  view,
  onView,
  onOpen,
  openKey,
}: {
  data: TodoData
  categoriesById: Map<string, CategoryConfig>
  view: TodoView
  onView: (v: TodoView) => void
  onOpen: (place: TodoPlace) => void
  /** The place open beside the list, on a computer. */
  openKey?: string
}) {
  const places = todoPlaces(data, categoriesById)
  const shown = shownPlaces(places, view)
  const setupToGo = setupLeft(data.setup)
  const toggle = (v: TodoFilter | 'all') =>
    onView({ ...view, filters: v === 'all' ? [] : view.filters.includes(v) ? view.filters.filter((f) => f !== v) : [...view.filters, v] })
  // As Places' Category menu (the user, Nov 2), with only the categories
  // something waits in under the search and Show (Nov 4), and the one
  // picked even once it's emptied.
  const besideCategory = shownPlaces(places, { ...view, category: '' })
  const inCategory = (id: string) => besideCategory.filter((p) => p.category === id).length
  const categories = [...categoriesById.values()].filter((c) => c.id === view.category || inCategory(c.id) > 0)

  return (
    <div className="flex flex-col gap-4">
      {data.setup && <SetupChecklist setup={data.setup} />}

      {places.length === 0 ? (
        setupToGo > 0 ? (
          <p className="m-0 text-[0.9375rem] text-slate-600">Nothing else to do.</p>
        ) : (
          <AdminEmpty>
            <span className="block text-[1.0625rem] font-bold text-slate-900">Nothing to do</span>
            <span className="block mt-1">Every place was read this morning</span>
          </AdminEmpty>
        )
      ) : (
        <>
          {(places.length > TOOLS_FROM || view.query || view.filters.length > 0 || view.category) && (
          <>
          <SearchBox value={view.query} onChange={(query) => onView({ ...view, query })} label="Find a place by name" />
          <div className="flex gap-2">
            <AdminMenu
              name="Show"
              value="all"
              several={view.filters}
              showValue
              options={FILTERS.map((f) => ({ ...f, count: f.value === 'all' ? places.length : places.filter((p) => p.things.some((t) => t.filter === f.value)).length }))}
              onChange={toggle}
            />
            <AdminMenu
              name="Category"
              value={view.category}
              options={[{ value: '', label: 'All categories' }, ...categories.map((c) => ({ value: c.id, label: c.pluralLabel, count: inCategory(c.id) }))]}
              onChange={(category) => onView({ ...view, category })}
            />
            <AdminMenu name="Sort" value={view.sort} showValue options={SORTS} onChange={(sort) => onView({ ...view, sort })} />
          </div>
          </>
          )}

          {shown.length === 0 ? (
            <AdminEmpty>None here.</AdminEmpty>
          ) : (
            // Beside an open place, the rows run edge to edge down the
            // column, the open one barred in blue (N6Desk).
            <div className={openKey ? 'md:[&_section>div]:-mx-4 md:[&_section>div]:rounded-none md:[&_section>div]:border-x-0 md:[&_section>div]:border-b-0' : ''}>
              <AdminList label="Waiting" testId="todo-places">
                {shown.map((p) => (
                  <div key={p.key} data-place={p.key} aria-current={p.key === openKey || undefined}>
                    <ListRow
                      onClick={() => onOpen(p)}
                      // Feedback's rows are all the site's: what each says tells them apart.
                      label={p.things[0]?.kind === 'feedback' ? `Open ${p.name}, ${placeLine(p)}` : `Open ${p.name}`}
                      name={p.name}
                      line={placeLine(p)}
                      aside={p.at ? shortDay(p.at) : undefined}
                      current={p.key === openKey}
                    />
                  </div>
                ))}
              </AdminList>
            </div>
          )}
        </>
      )}
    </div>
  )
}
