import { notFound } from 'next/navigation'
import { knownParams } from '@/lib/knownCommunity'
import { listApprovedResources } from '@/lib/resourceStore'
import { hospitalChoices } from '@/lib/hospitalChoices'
import { loadEventLinks } from '@/lib/eventLinksLoad'
import SlugScreen from './SlugScreen'
import { resolveSlug } from './resolveSlug'

// ─────────────────────────────────────────────────────────────────────────────
// A category's screen, drawn once for two addresses: the category's own
// (/philly/grocery) and each of its places' (/philly/grocery/goldi-a1b2c3).
//
// It is here, in the layout the two share, so that opening a place from the
// list is a real change of address and the list is still there on Back,
// scrolled where it was, its search and filters as they were: a layout stays
// mounted across the pages under it. The screen reads which place is open
// from the address (SlugScreen), and the pages under it add only what is
// theirs alone: the title and description of the tab, and the page's
// structured data.
//
// Until Dec 30 each address drew the screen itself, so a place opened from
// the list could not have its own address without losing the list, and was
// written as `?item=<id>` on the category's by hand instead: two addresses
// for one place (the owner: "why do we have different urls I'm confused").
// ─────────────────────────────────────────────────────────────────────────────

// Waits for the server on purpose, as every community screen but About
// does: see `instant` in [community]/layout.tsx.
export const instant = false

export default async function SlugLayout(props: LayoutProps<'/[community]/[slug]'>) {
  const { community, slug } = await knownParams(props.params)
  const resolved = await resolveSlug(community, slug)
  if (!resolved) notFound()

  // Only a category has listings; a form doesn't. Loaded here so the directory
  // ships with its places in the HTML rather than fetching them after
  // hydration — this is the page someone opens to find a kosher grocery, so
  // it's the one where a round trip costs the most.
  //
  // null on failure, deliberately distinct from an empty category. See
  // ResourceLoader's `items` prop.
  const listings =
    resolved.kind === 'category'
      ? await listApprovedResources(community, { category: resolved.id }).catch((err) => {
          console.error(`[${slug}] listings failed to load:`, err)
          return null
        })
      : []

  // The volunteer form's "Where can you help?" lists the community's
  // hospitals, which are its places on a page with bikur cholim contacts
  // (hospitalChoices) like any other place (Nov 29: the old hospital table
  // they once came from is gone). Only a form asks.
  const hospitals = resolved.kind === 'form' ? await hospitalChoices(community).catch(() => []) : []
  const eventLinks = resolved.kind === 'category' ? await loadEventLinks(community) : undefined

  return (
    // No Suspense boundary here: the form's is its own (SlugScreen), and the
    // category/view branch reads the query string only inside the narrower
    // one around FindResourcesConnected. A boundary around the whole screen
    // painted its empty fallback first and then jumped (Nov 24).
    <>
      <SlugScreen slug={resolved.kind === 'category' ? resolved.id : slug} kind={resolved.kind} listings={listings} hospitals={hospitals} eventLinks={eventLinks} />
      {props.children}
    </>
  )
}
