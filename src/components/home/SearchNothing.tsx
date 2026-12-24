'use client'

import AskTheGroup, { type AskTheGroupWords } from './AskTheGroup'

/** Nothing found on a phone's search screen (board S5): what every search
 *  shows (AskTheGroup), in the middle of the empty screen. */
export default function SearchNothing({ query, sharePath, onAdd, testId = 'search-nothing', ...words }: AskTheGroupWords & { query: string; sharePath: string; onAdd?: () => void; testId?: string }) {
  return (
    <div data-testid={testId} className="flex min-h-[60%] flex-col justify-center pt-16">
      <AskTheGroup query={query} sharePath={sharePath} onAdd={onAdd} {...words} />
    </div>
  )
}
