import type { CategoryConfig } from './categories'
import { listCategoriesUncached, updateCategory } from './categoryStore'
import { withCertifier } from './placeListDraft'
import { NO_PLACES_READ, type ListRunReach } from './placeListRun'
import type { ListOf } from './listOf'
import { DIRECTORY_CREATOR, PLACE_LIST_CREATOR } from './placeListWatch'
import { runAndRecord } from './watchRunner'
import { addWatch, removeWatch } from './watchStore'
import type { Watch, WatchOutcome } from './watches'

// A list of places kept and read (Add's box, Dec 24; a new city's finder,
// Dec 31): the one way in for both. Its certifier becomes one of the page's
// choices, so its places can say it (placeListDraft's withCertifier): the
// one thing here a visitor can see, so `changed` is called when it does.

export type KeptList = { watch: Watch; outcome: WatchOutcome }

export async function keepPlaceList(
  community: string,
  list: { url: string; who: string; /** Whose list it is was said: `who` may be made a choice. */ certifier: boolean; /** What it is of (listOf.ts). */ of: ListOf; /** Read now, and not kept to be read again. */ once?: boolean },
  { categories, changed, finder }: { categories: readonly CategoryConfig[]; changed: () => Promise<void>; finder?: Pick<ListRunReach, 'fileNew'> },
): Promise<KeptList | null> {
  const more = list.of === 'kosher' && list.certifier ? withCertifier(categories, list.who) : []
  for (const page of more) await updateCategory(community, page.category.id, { fields: page.category.detailFields })
  if (more.length) await changed()
  const watch = await addWatch(community, { kind: 'website', url: list.url, resourceId: null, label: list.who, createdBy: list.of === 'kosher' ? PLACE_LIST_CREATOR : DIRECTORY_CREATOR })
  if (!watch) return null
  const { outcome } = await runAndRecord(watch, undefined, undefined, { full: true, finder })
  // Taken for a list, and not one place could be read from it (a directory
  // of certifiers, given in a city never read, Dec 26): not kept as a
  // source that fails every night, and the choice added for it is taken back.
  if (!outcome.ok && outcome.error === NO_PLACES_READ) {
    await removeWatch(community, watch.id)
    for (const page of more) {
      const was = categories.find((c) => c.id === page.category.id)
      if (was) await updateCategory(community, was.id, { fields: was.detailFields })
    }
    if (more.length) await changed()
    return null
  }
  if (list.once) await removeWatch(community, watch.id)
  return { watch, outcome }
}

/** A certifier taken back out of the pages' choices (Not our certifier),
 *  except where a place in the guide says it. */
export async function dropCertifier(community: string, who: string, used: (category: string, field: string, value: string) => boolean): Promise<boolean> {
  let any = false
  for (const page of await listCategoriesUncached(community)) {
    const detailFields = page.detailFields.map((f) => {
      const options = f.type === 'select' ? f.options : undefined
      if (!options?.some((o) => o.value === who) || used(page.id, f.key, who)) return f
      any = true
      return { ...f, options: options.filter((o) => o.value !== who) }
    })
    if (detailFields.some((f, i) => f !== page.detailFields[i])) await updateCategory(community, page.id, { fields: detailFields })
  }
  return any
}
