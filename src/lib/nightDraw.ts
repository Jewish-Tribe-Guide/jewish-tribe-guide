import type { Render } from './menuReader'

// ── Drawing pages in a browser on the nightly run (Nov 29) ──────────────────
// Until Nov 29 a run drew one page a night (MENU_RENDERS_PER_RUN), a limit
// set on Oct 20 when the run had a minute for every watch. It has five
// minutes now and ends in about 90 seconds, and Philly's five menus a
// script draws (Mike's, Center City Pretzel, Insomnia, Shlomo's, LUHV)
// took turns: each read every fifth night, four unread every night, and
// after two nights To do showed them as not loading. Measured locally,
// each drew in 2–5 seconds. Now a run draws every page that needs it
// before drawUntil (its last start, watchesRun.ts), one browser at a time:
// six watches run side by side, and six browsers at once in one function
// is memory nothing has measured. Menus (menuWatchRun.ts) and listing
// pages (listingPageRun.ts) share the one browser.

let browserFree: Promise<void> = Promise.resolve()
let turns = 0

/** Waits for the run's one browser; the answer frees it. Each wait, turn
 *  and freeing is logged with its time (Dec 3: a run hung waiting). */
function drawOneAtATime(url: string): Promise<() => void> {
  const id = `t${++turns}`
  const asked = Date.now()
  console.log(`[nightDraw] ${id} waiting ${url}`)
  let free!: () => void
  const mine = new Promise<void>((r) => (free = r))
  const turn = browserFree.then(() => {
    const taken = Date.now()
    console.log(`[nightDraw] ${id} turn after ${taken - asked}ms ${url}`)
    return () => {
      console.log(`[nightDraw] ${id} freed after ${Date.now() - taken}ms ${url}`)
      free()
    }
  })
  browserFree = browserFree.then(() => mine)
  return turn
}

/** `render`, held to the nightly run's rules when `limits` is given (null
 *  for "Check now", which always draws): no page drawn after
 *  `limits.drawUntil`, one browser at a time, and none when `may()` says
 *  no (a menu with no AI read left to read it). `state.undrawn`: a page
 *  wasn't drawn for one of those, or for want of the browser itself
 *  (ours, so not held against the page). Call `done()` after the page's
 *  renderer is closed, to free the browser for the next. */
export function drawnInTurn(render: Render, limits: { drawUntil?: number } | null, may: () => boolean = () => true) {
  const state: { undrawn: boolean; free?: () => void } = { undrawn: false }
  const late = () => limits?.drawUntil !== undefined && Date.now() > limits.drawUntil
  const inTurn: Render = async (url, trouble) => {
    if (limits) {
      if (late() || !may()) {
        state.undrawn = true
        return null
      }
      state.free ??= await drawOneAtATime(url)
      // Waited past the run's last start for its turn: the next night's.
      if (late()) {
        state.undrawn = true
        return null
      }
    }
    return render(url, (t) => {
      if (t.why === 'no_browser') state.undrawn = true
      trouble?.(t)
    })
  }
  return { render: inTurn, state, done: () => state.free?.() }
}
