'use client'

import { useCallback, useState } from 'react'
import { adminBase } from '@/lib/adminNav'
import type { CategoryConfig } from '@/lib/categories'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { categoriesBySection } from '@/lib/categoriesBySection'
import { useCommunitySlug } from '@/lib/communityContext'
import type { PageChoice } from '@/lib/communityPages'
import type { HomeSection } from '@/lib/homeSections'
import { includesLine } from '@/lib/readyMade'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { PlusIcon } from '@/components/icons'
import { ADMIN_SMALL, AdminList, ListRow } from './AdminList'
import { useIsSuperAdmin } from './AdminAuthGate'
import { AdminBack, AdminEmpty, AdminSwitch } from './AdminUI'
import { useAdminApi } from './useAdminApi'

// Categories (page E, boards 7 to 9, approved Jan 2): the guide's
// categories under the home page's own headings and in its order, one
// opened to what it's for and whether it's on the site, and the ready-made
// ones not here yet, to add. Changing a category's fields is the site
// owner's (Category pages); whether an admin may make a category of their
// own is still the owner's open question, so it isn't offered here.

const glyph = (c: { id: string; icon?: string }) => <CategoryGlyph categoryId={c.id} icon={c.icon ?? ''} className="size-6 shrink-0 text-slate-700" />
const words = (e: unknown, other: string) => (e instanceof Error ? e.message : other)

function Problem({ children }: { children: string | null }) {
  return children ? <p role="alert" className="m-0 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{children}</p> : null
}

function useCategoryList(token: string) {
  const api = useAdminApi(token)
  const [categories, setCategories] = useState<CategoryConfig[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(
    () =>
      api.get<{ categories: CategoryConfig[] }>('/api/admin/categories').then(
        (r) => setCategories(r.categories),
        (e) => setError(words(e, 'Could not load the categories.')),
      ),
    [api],
  )
  useLoadOnMount(load)
  return { api, categories, setCategories, error, setError }
}

export default function CategoriesScreen({ token }: { token: string }) {
  const base = `${adminBase(useCommunitySlug())}/categories`
  const { api, categories, error } = useCategoryList(token)
  const [sections, setSections] = useState<HomeSection[] | null>(null)
  const load = useCallback(() => {
    // Without the headings, the categories still show, in one list.
    api.get<{ sections: HomeSection[] }>('/api/admin/home-sections').then((r) => setSections(r.sections), () => setSections([]))
  }, [api])
  useLoadOnMount(load)

  return (
    <div className="flex flex-col gap-5">
      <Problem>{error}</Problem>
      {!categories || !sections ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : (
        categoriesBySection(categories, sections).map((g) => (
          <AdminList key={g.title} title={g.title || undefined} label="Categories">
            {g.categories.map((c) => (
              <ListRow key={c.id} href={`${base}/cat:${c.id}`} lead={glyph(c)} name={c.pluralLabel || c.label} aside={c.active === false ? 'Off' : undefined} />
            ))}
          </AdminList>
        ))
      )}
      <AdminList label="Add a category">
        <ListRow href={`${base}/add`} lead={<PlusIcon className="size-6 shrink-0 text-primary" />} name={<span className="text-primary">Add a category</span>} />
      </AdminList>
    </div>
  )
}

/** One category: what it's for, and whether it's on the site. */
export function OneCategory({ token, id }: { token: string; id: string }) {
  const admin = adminBase(useCommunitySlug())
  const owner = useIsSuperAdmin()
  const { api, categories, setCategories, error, setError } = useCategoryList(token)
  const [saving, setSaving] = useState(false)
  const c = categories?.find((x) => x.id === id)

  async function turn(on: boolean) {
    if (!c || saving) return
    const set = (active: boolean) => setCategories((all) => all && all.map((x) => (x.id === id ? { ...x, active } : x)))
    set(on)
    setError(null)
    setSaving(true)
    try {
      // A page of places goes on the home page with it; candle lighting is
      // a page of the site's own.
      if (c.kind === 'listing') await api.post('/api/admin/setup/categories', { id, on }, 'Could not save that.')
      else await api.send('PATCH', `/api/admin/categories/${encodeURIComponent(id)}`, { active: on }, 'Could not save that.')
    } catch (e) {
      set(!on)
      setError(words(e, 'Could not save that.'))
    } finally {
      setSaving(false)
    }
  }

  const about = c?.description?.trim() ?? ''
  const shows = c?.kind === 'listing' ? includesLine(c) : ''
  return (
    <div className="flex max-w-[720px] flex-col gap-4">
      <AdminBack back={{ label: 'Categories', href: `${admin}/categories` }} title={c ? c.pluralLabel || c.label : ''} />
      <Problem>{error}</Problem>
      {!categories ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : !c ? (
        <AdminEmpty>There is no such category.</AdminEmpty>
      ) : (
        <>
          {(about || shows) && (
            <p className="m-0 text-[1rem] leading-6 text-slate-700">{[about && (/[.!?]$/.test(about) ? about : `${about}.`), shows && `Each one shows ${shows}.`].filter(Boolean).join(' ')}</p>
          )}
          <AdminList label="On the site">
            <ListRow name="Show on the site" right={<AdminSwitch checked={c.active !== false} onChange={(on) => void turn(on)} label={`Show ${c.pluralLabel || c.label} on the site`} />} />
            {owner && c.kind === 'listing' && <ListRow href={`${admin}/category-pages/cat:${c.id}`} name="Edit its page" line="Site owner only" />}
          </AdminList>
        </>
      )}
    </div>
  )
}

/** The ready-made categories this guide hasn't got, each with what it
 *  shows. One it has and turned off is in Categories, as Off. */
export function AddCategory({ token }: { token: string }) {
  const api = useAdminApi(token)
  const base = `${adminBase(useCommunitySlug())}/categories`
  const [choices, setChoices] = useState<PageChoice[] | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [added, setAdded] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    api.get<{ choices: PageChoice[] }>('/api/admin/setup/categories').then(
      (r) => setChoices(r.choices.filter((c) => !c.own)),
      (e) => setError(words(e, 'Could not load the categories.')),
    )
  }, [api])
  useLoadOnMount(load)

  async function add(id: string) {
    setAdding(id)
    setError(null)
    try {
      await api.post('/api/admin/setup/categories', { id, on: true }, 'Could not add it.')
      setAdded((a) => [...a, id])
    } catch (e) {
      setError(words(e, 'Could not add it.'))
    } finally {
      setAdding(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'Categories', href: base }} title="Add a category" />
      <Problem>{error}</Problem>
      {!choices ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : choices.length === 0 ? (
        <AdminEmpty>Your guide has every category there is.</AdminEmpty>
      ) : (
        <AdminList label="Categories to add">
          {choices.map((c) => (
            <ListRow
              key={c.id}
              lead={glyph(c)}
              name={c.label}
              line={c.line}
              right={
                added.includes(c.id) ? (
                  <span role="status" className="shrink-0 text-[0.9375rem] font-semibold text-green-700">Added</span>
                ) : (
                  <button type="button" disabled={!!adding} onClick={() => void add(c.id)} aria-label={`Add ${c.label}`} className={ADMIN_SMALL}>
                    {adding === c.id ? 'Adding…' : 'Add'}
                  </button>
                )
              }
            />
          ))}
        </AdminList>
      )}
    </div>
  )
}
