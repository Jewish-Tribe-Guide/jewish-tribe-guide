import type { CategoryConfig } from './categories'
import type { ListedPlace } from './placeListRead'
import { DEFAULT_READER_MODEL } from './readQuestion'
import { whenFieldOf } from './whenField'

// ── What a list is of (Jan 2) ─────────────────────────────────────────────
// Until now every list an admin gave was taken for a kosher certifier's:
// its owner became the certifier of each place on it, and each went on the
// page with a hechsher. A federation's page of shuls would have been
// drafted under Food, certified by the federation. The reading itself was
// never the trouble: the one list reader read a page of 32 shuls, one of 21
// mikvahs and a mixed directory of 50 as they are.
//
// So two things are asked that were assumed. Once, when a list is given:
// is it a list of kosher food, whose owner says what is certified, or a
// list of places (readListOf)? And of each row of a list of places: which
// of this community's own pages is it for (readListPages)? By the pages'
// names and what they hold, as the admin has them, so no kind of place is
// named here. Everything else about a list is the same for both.

export type ListOf = 'kosher' | 'places'

type Opts = { apiKey: string; model?: string; fetchImpl?: typeof fetch }

const MAX_TEXT = 12_000

async function ask(system: string, user: string, { apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: Opts): Promise<Record<string, unknown>> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(60_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  const raw = JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as unknown
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
}

const LIST_OF_PROMPT = `You are shown the title and words of a web page that lists places. Say which of two it is.

"kosher": the places are on it because of their kosher food: a kosher certifier's list of what it certifies, or a guide to where kosher food is sold. Restaurants, caterers, bakeries, groceries or food makers are what it lists.
"places": any other list: shuls, mikvahs, schools, cemeteries, agencies, shops, or a community's directory of several kinds of places, also when some of them sell kosher food.

Answer in JSON: {"is":"kosher"} or {"is":"places"}.`

/** What a list is of. Null when the reader gives neither answer. */
export async function readListOf(words: string, opts: Opts): Promise<ListOf | null> {
  const { is } = await ask(LIST_OF_PROMPT, words.slice(0, MAX_TEXT), opts)
  return is === 'kosher' || is === 'places' ? is : null
}

/** The pages a place off a list can go on: every shown page of listings but
 *  the page of events, which has its own lists (calendars). */
export function listPageChoices(categories: readonly CategoryConfig[]): CategoryConfig[] {
  return categories.filter((c) => c.active !== false && c.kind === 'listing' && !whenFieldOf(c))
}

const PAGES_PROMPT = `You are given the pages of a local Jewish guide, numbered, and the places a web page lists, numbered. For each place, say which page of the guide it belongs on.

Go by what the place itself is: its name, what its list calls it and the heading it is under. Each page holds one kind of place, by its name. A place that is of no page's kind (an organization's office, a person, a service, a charity, a programme, an online shop, when no page is for those) is 0. So is one you can't tell. Never put a place on the nearest page for want of a better one.

Answer in JSON with every place's number: {"pages":{"1":3,"2":0}}.`

/** Places asked about at once. */
const AT_ONCE = 50

/** Which of the guide's pages each place is for, by its place in the list:
 *  a page's id, or null for one that is for none of them. Throws when the
 *  reader can't be asked: then no one knows, and the list is read again. */
export async function readListPages(title: string, places: readonly Pick<ListedPlace, 'name' | 'kind' | 'address'>[], pages: readonly Pick<CategoryConfig, 'id' | 'label' | 'pluralLabel'>[], opts: Opts): Promise<(string | null)[]> {
  if (!places.length || !pages.length) return places.map(() => null)
  const named = pages.map((p, i) => `${i + 1}. ${p.pluralLabel || p.label}`).join('\n')
  const groups = Array.from({ length: Math.ceil(places.length / AT_ONCE) }, (_, i) => places.slice(i * AT_ONCE, (i + 1) * AT_ONCE))
  const answers = await Promise.all(
    groups.map(async (group) => {
      const rows = group.map((p, i) => `${i + 1}. ${p.name.trim()}${p.kind?.trim() ? ` (${p.kind.trim()})` : ''}${p.address?.trim() ? `, ${p.address.trim()}` : ''}`).join('\n')
      const got = (await ask(PAGES_PROMPT, `The guide's pages:\n${named}\n\nThe places, from “${title}”:\n${rows}`, opts)).pages
      const said = got && typeof got === 'object' ? (got as Record<string, unknown>) : {}
      return group.map((_, i) => pages[Number(said[String(i + 1)]) - 1]?.id ?? null)
    }),
  )
  return answers.flat()
}
