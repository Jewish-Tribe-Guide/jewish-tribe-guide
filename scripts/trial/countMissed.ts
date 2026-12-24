/** How many times a judge's missed-times box names: one a line, and a
 *  line ending "×3" (or "x3") is three, for one minyan missed on several
 *  days. Blank lines count nothing. */
export function countMissed(text: string | undefined): number {
  return (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .reduce((n, l) => n + Number(l.match(/[×x]\s*(\d+)$/i)?.[1] ?? 1), 0)
}
