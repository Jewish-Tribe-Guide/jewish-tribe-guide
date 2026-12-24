/** A name in parts, the letters typed marked, as Google's search list
 *  greys them (board S8, Dec 14): each typed word, where a word of the name
 *  starts with it ("bag" in "NY Bagel & Deli Shop"). Accents and case
 *  don't count ("bombon" marks "Bombón"). Nothing typed, one plain part. */
export function typedParts(name: string, query: string): { text: string; typed: boolean }[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? []
  const marked = new Array<boolean>(name.length).fill(false)
  for (const m of name.matchAll(/[\p{L}\p{N}'’]+/gu)) {
    const start = m.index ?? 0
    let longest = 0
    for (const w of words) {
      if (w.length > longest && w.length <= m[0].length && m[0].slice(0, w.length).localeCompare(w, undefined, { sensitivity: 'base' }) === 0) longest = w.length
    }
    for (let i = start; i < start + longest; i++) marked[i] = true
  }
  const parts: { text: string; typed: boolean }[] = []
  for (let i = 0; i < name.length; i++) {
    const last = parts[parts.length - 1]
    if (last && last.typed === marked[i]) last.text += name[i]
    else parts.push({ text: name[i]!, typed: marked[i]! })
  }
  return parts.length ? parts : [{ text: name, typed: false }]
}
