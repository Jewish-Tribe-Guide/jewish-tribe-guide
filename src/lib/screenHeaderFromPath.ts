import { holdsListings, type CategoryConfig } from './categories'
import { KIND_ADDRESSES } from './routes'
import type { ScreenHeaderState } from './headerVisibility'
import type { MobileTabConfig } from './siteSettings'

const noop = () => {}

/** What a screen will put in the phone's header (useSetScreenHeader,
 *  useSetTabHeader), told from its address, for the paint before the
 *  screen has run and said so itself. The same titles those screens set:
 *  a category's page (and a listing's, with the guide's name over it, the
 *  Eruv page's included), the zmanim page, and a tab's own page. Anything else is null, the
 *  logo and the site's name, as before. */
export function screenHeaderFromPath(
  pathname: string,
  categories: readonly Pick<CategoryConfig, 'id' | 'kind' | 'pluralLabel'>[],
  tabs: readonly Pick<MobileTabConfig, 'target' | 'label'>[] | null,
): ScreenHeaderState {
  // ['', community, ...rest]
  const rest = pathname.split('/').filter(Boolean).slice(1)
  const [first, second, ...more] = rest
  if (!first || more.length > 0) return null
  const tabLabel = (target: string) => tabs?.find((t) => t.target === target)?.label?.trim() || null
  if (!second) {
    if (first === 'you') return { title: tabLabel('you') ?? 'You' }
    if (first === 'changes') return { title: tabLabel('changes') ?? 'What changed' }
    if (first === 'browse') return { title: tabLabel('browse') ?? 'Browse' }
    if (first === 'feedback') {
      const tab = tabLabel('feedback')
      return tab ? { title: tab } : { title: 'Feedback', onBack: noop }
    }
  }
  // A short address (/eruv) is the page of its kind (routes.ts).
  const kind = (KIND_ADDRESSES as Record<string, string>)[first]
  const category = categories.find((c) => c.id === first) ?? (kind ? categories.find((c) => c.kind === kind) : undefined)
  if (!category) return null
  if (holdsListings(category)) return second ? { title: category.pluralLabel, onBack: noop, named: true } : { title: category.pluralLabel, onBack: noop }
  if (category.kind === 'zmanim' && !second) return { title: category.pluralLabel, onBack: noop }
  return null
}
