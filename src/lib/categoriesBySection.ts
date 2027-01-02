import type { CategoryConfig } from './categories'
import type { HomeSection } from './homeSections'

export type CategoryGroup = { title: string; categories: CategoryConfig[] }

/** The categories as the home page has them: under its headings, in its
 *  order. One under no heading comes last, by name; with no headings at
 *  all, that one group has no title. */
export function categoriesBySection(categories: readonly CategoryConfig[], sections: readonly Pick<HomeSection, 'kind' | 'title' | 'cardIds' | 'sortOrder'>[]): CategoryGroup[] {
  const left = new Map(categories.map((c) => [c.id, c]))
  const groups: CategoryGroup[] = []
  for (const s of [...sections].sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (s.kind !== 'section') continue
    const its = s.cardIds.flatMap((id) => {
      const c = left.get(id)
      left.delete(id)
      return c ? [c] : []
    })
    if (its.length) groups.push({ title: s.title, categories: its })
  }
  const rest = [...left.values()].sort((a, b) => a.pluralLabel.localeCompare(b.pluralLabel))
  if (rest.length) groups.push({ title: groups.length ? 'Not on the home page' : '', categories: rest })
  return groups
}
