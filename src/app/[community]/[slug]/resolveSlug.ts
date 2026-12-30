import { listCategories } from '@/lib/categoryStore'
import { listPublishedForms } from '@/lib/formStore'
import { FIXED_VIEW_KINDS, SHORT_ADDRESSES, RESERVED_SLUGS } from '@/lib/routes'

// What a slug under a community is: a category's page, a form, or a fixed
// view. Read by the layout that draws its screen and by the pages under it
// (their titles, and their 404s).

export type Resolved =
  // `id`: the page's own slug, which a short address (`/eruv`) leads to.
  | { kind: 'category'; label: string; description: string; id: string }
  | { kind: 'form'; label: string; description: string }
  // Zmanim & Shabbos — see FIXED_VIEW_KINDS.
  | { kind: 'view'; label: string; description: string }

export async function resolveSlug(community: string, slug: string): Promise<Resolved | null> {
  // An old short address (`/eruv`): the page it leads to, as at its own slug.
  const shortAddress = Object.hasOwn(SHORT_ADDRESSES, slug) ? SHORT_ADDRESSES[slug] : null
  if (shortAddress) {
    const categories = await listCategories(community).catch(() => [])
    const category = shortAddress(categories)
    if (!category) return null
    return { kind: 'category', label: category.pluralLabel || category.label, description: category.description, id: category.id }
  }
  // Checked before RESERVED_SLUGS, not after: these three slugs ARE reserved
  // (see FIXED_VIEW_KINDS), so the check below would otherwise 404 them before
  // this ever ran.
  const fixedKind = FIXED_VIEW_KINDS[slug]
  if (fixedKind) {
    const categories = await listCategories(community).catch(() => [])
    // The card that links here (see resourceCards) only exists once this
    // category does — a link to an unconfigured fixed view is exactly as
    // stale as a link to a deleted category, so it 404s the same way.
    const category = categories.find((c) => c.kind === fixedKind)
    if (!category) return null
    return { kind: 'view', label: category.pluralLabel || category.label, description: category.description }
  }

  if (RESERVED_SLUGS.has(slug)) return null

  const [categories, forms] = await Promise.all([
    listCategories(community).catch(() => []),
    listPublishedForms(community).catch(() => []),
  ])

  // Category wins, matching how the tab bar has always resolved a target.
  const category = categories.find((c) => c.id === slug)
  if (category) {
    return {
      kind: 'category',
      label: category.pluralLabel || category.label,
      description: category.description,
      id: category.id,
    }
  }

  const form = forms.find((f) => f.id === slug)
  if (form) return { kind: 'form', label: form.title, description: '' }

  return null
}
