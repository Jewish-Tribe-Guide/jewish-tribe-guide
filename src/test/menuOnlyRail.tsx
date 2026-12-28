import type { ReactNode } from 'react'

// A page's rail in a component test (vitest.setup.ts): the page's own menu
// and nothing else. The real one (PageRail) is the home's rail, which needs
// the site's whole frame around it (the visitor's location, the header's
// state, the community's listings); a test of one page hasn't got that and
// isn't about it. PageRail.test.tsx unmocks this to test the rail itself.
export default function MenuOnlyRail({ menu }: { menu?: ReactNode; comingUp?: boolean }) {
  return <>{menu ?? null}</>
}
