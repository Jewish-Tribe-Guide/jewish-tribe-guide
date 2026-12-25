import { ownSiteFrom } from './placeDraftGiven'

// A place's own website, found the way a person finds it (the user, Dec
// 24: "google it, find a primary source and then when I needed the place
// itself I'd put it into google maps"). Google Maps has no pin for a
// mikvah inside a shul, and no website for many a small shop; a web search
// for the name finds its own site.
//
// The search only finds the address of a site. Our own code opens and
// reads it, and checks it is that place's (placeDraftRun.ts), so no fact
// about the place comes from the AI.

const MODEL = 'gpt-4.1-mini'
const TIMEOUT_MS = 45_000

/** The place's own website, or null: none found, a directory or a social
 *  page, or the search failed. Never throws. */
export async function findOwnSite(name: string, near: string, opts: { apiKey: string; fetchImpl?: typeof fetch }): Promise<string | null> {
  const asked = `${name.trim()}${near.trim() ? `, ${near.trim()}` : ''}`
  if (!name.trim()) return null
  // Asked again once when the answer holds no site: the same question has
  // come back as a sentence with only a map link in it (Dec 24), and as
  // the site's address a moment later.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await (opts.fetchImpl ?? fetch)('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opts.apiKey}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          model: MODEL,
          tools: [{ type: 'web_search' }],
          tool_choice: 'required',
          input: `Find the official website of this place: ${asked}. It may be a page of a larger body's own site (a mikvah's page on its synagogue's site). Never a directory, a review site, a map or a social media page. Reply with only the URL, or NONE if it has no website of its own.`,
        }),
      })
      if (!res.ok) return null
      const body = (await res.json()) as { output?: { type: string; content?: { text?: string }[] }[] }
      const text = (body.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []).map((c) => c.text ?? '').join(' ')
      const site = ownSiteFrom(text)
      if (site || /^\s*NONE\b/i.test(text)) return site
    } catch {
      return null
    }
  }
  return null
}
