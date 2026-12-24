'use client'

// Loads backGuard.ts, cameBack.ts and backOnSite.ts (and letGoOnDrag.ts, every
// search box's drag rule) on every page, before anything mounts, so their Back
// listeners are added ahead of the router's (see that file). Draws nothing.
import '@/lib/backGuard'
import '@/lib/cameBack'
import '@/lib/backOnSite'
import '@/lib/letGoOnDrag'

export default function BackGuardFirst() {
  return null
}
