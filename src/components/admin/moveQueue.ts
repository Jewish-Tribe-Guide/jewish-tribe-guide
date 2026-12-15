// The page's one queue of history moves (useScreenHistory): each waits for
// the one before to land. Its own module, with nothing imported, so the
// unit setup can empty it between tests (vitest.setup.ts).

let queue: Promise<void> = Promise.resolve()
let round = 0

export function next(move: () => Promise<void>): Promise<void> {
  const mine = round
  // The page gone (a test torn down mid-move), or the queue emptied since:
  // nothing left to move, and working out an address would throw after the
  // file had passed.
  const run = queue.then(() => (typeof window === 'undefined' || mine !== round ? undefined : move()))
  // A move that fails is its caller's to hear about; the ones after it
  // still run.
  queue = run.catch(() => undefined)
  return run
}

/** Whether the queue has been emptied since `at` (from `currentRound`). */
export const currentRound = () => round
export const emptiedSince = (at: number) => at !== round

/** Drops every move still waiting. For tests: a test's router never lands
 *  a push, so each move waits out its limit, and one queued in a test
 *  landed seconds later in the next (Landing.test, Dec 14: "/?sheet=search"
 *  pushed into a test that opened nothing). */
export function dropPendingMoves(): void {
  round++
  queue = Promise.resolve()
}
