// ── The exam's marking (Dec 22) ─────────────────────────────────────────────
// The reader is the product, and until now each fix was checked on the one
// place that prompted it. The exam is a fixed set of pages, each saved as
// the reader got it, with the lines a person judged right or wrong. After
// any change the reader is run over all of them again and marked here:
// which right lines it still gives, which it lost, which wrong lines it
// still gives, and what it gives that nobody has judged.

/** What a person judged for one page: the lines the reader gave that were
 *  right, and the ones that were wrong. */
export type Judged = { right: readonly string[]; wrong: readonly string[] }

export type CaseScore = {
  /** Judged right, and read again. */
  rightKept: string[]
  /** Judged right, and no longer read. */
  rightLost: string[]
  /** Judged wrong, and no longer read. */
  wrongGone: string[]
  /** Judged wrong, and still read. */
  wrongStill: string[]
  /** Read now, and never judged: neither credit nor blame until a person looks. */
  unjudged: string[]
  /** Judged right and read again with its note in other words: [as judged, as read]. */
  reworded: [string, string][]
}

/** A line as it is compared: spacing, dashes and quote marks evened out,
 *  so a line isn't "lost" for a different dash. */
export const sameLine = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()

/** The minyan a line is: which tefillah, which days or date, what time,
 *  which season. Not the note in brackets after it, which the reader words
 *  afresh each time ("(Masked; In-person)", "(MASKED), In-Person"): Kol
 *  Tzedek's Shabbos morning was "lost" for its note alone. */
export const minyanOf = (line: string) => {
  const s = sameLine(line)
  const note = s.search(/\s*[(,;]/)
  const time = s.match(/\b\d{1,2}:\d{2}\s*(?:am|pm)?|\b(?:at|before|after)\b[^(·]*/)
  // Everything up to the end of its time, and its season if it names one.
  const upTo = time ? time.index! + time[0].length : note < 0 ? s.length : note
  const season = s.match(/·\s*(winter|summer)/)?.[0] ?? ''
  return `${s.slice(0, upTo).trim()}${season ? ` ${season}` : ''}`
}

export function scoreCase(read: readonly string[], judged: Judged): CaseScore {
  const exact = new Set(read.map(sameLine))
  const now = new Map(read.map((l) => [minyanOf(l), l] as const))
  const rightMinyanim = new Set(judged.right.map(minyanOf))
  // A line judged wrong for its time or day is wrong whatever its note
  // says now; one whose minyan was also judged right was wrong for its
  // note, and only that note is wrong.
  const stillWrong = (l: string) => (rightMinyanim.has(minyanOf(l)) ? exact.has(sameLine(l)) : now.has(minyanOf(l)))
  const known = new Set([...judged.right, ...judged.wrong].map(minyanOf))
  return {
    rightKept: judged.right.filter((l) => now.has(minyanOf(l))),
    rightLost: judged.right.filter((l) => !now.has(minyanOf(l))),
    wrongGone: judged.wrong.filter((l) => !stillWrong(l)),
    wrongStill: judged.wrong.filter(stillWrong),
    unjudged: read.filter((l) => !known.has(minyanOf(l))),
    reworded: judged.right.flatMap((l) => {
      const got = now.get(minyanOf(l))
      return got && sameLine(got) !== sameLine(l) ? [[l, got] as [string, string]] : []
    }),
  }
}

export type Total = { cases: number; right: number; rightKept: number; wrong: number; wrongStill: number; unjudged: number }

export function totalOf(scores: readonly CaseScore[]): Total {
  const n = (pick: (s: CaseScore) => unknown[]) => scores.reduce((sum, s) => sum + pick(s).length, 0)
  return { cases: scores.length, right: n((s) => s.rightKept) + n((s) => s.rightLost), rightKept: n((s) => s.rightKept), wrong: n((s) => s.wrongGone) + n((s) => s.wrongStill), wrongStill: n((s) => s.wrongStill), unjudged: n((s) => s.unjudged) }
}

/** What changed for one page since the run it is compared with. */
export function changed(before: readonly string[] | undefined, now: readonly string[]): { gained: string[]; lost: string[] } {
  if (!before) return { gained: [], lost: [] }
  const was = new Set(before.map(minyanOf))
  const is = new Set(now.map(minyanOf))
  return { gained: now.filter((l) => !was.has(minyanOf(l))), lost: before.filter((l) => !is.has(minyanOf(l))) }
}

/** A saved page's words without the people in them: the repository is
 *  public, and a shul's page gives its rabbi's phone and email and the
 *  links into its WhatsApp groups and Zoom rooms. Each link keeps its
 *  place and stays different from the others (the reader tells minyanim
 *  apart by them), under a made-up name. The reader is read against the
 *  page as saved here, so this changes no result. */
export function withoutContacts(text: string, made = new Map<string, string>()): string {
  const stand = (id: string) => made.get(id) ?? (made.set(id, `example${made.size + 1}`), made.get(id)!)
  return text
    .replace(/(chat\.whatsapp\.com\/)([A-Za-z0-9]+)(\?[^\s)"'<>]*)?/g, (_, host: string, id: string) => `${host}${stand(id)}`)
    .replace(/(zoom\.us\/(?:j|my|w)\/)([A-Za-z0-9.]+)(\?[^\s)"'<>]*)?/g, (_, host: string, id: string) => `${host}${stand(id)}`)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'name@example.org')
    .replace(/(?:\+?1[-.\s]?)?\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, '(000) 000-0000')
}

/** The same for everything written inside a saved value. One pass over the
 *  whole, so a link stands under the same name wherever it appears. */
export function withoutContactsIn<T>(value: T): T {
  const made = new Map<string, string>()
  const walk = (v: unknown): unknown =>
    typeof v === 'string' ? withoutContacts(v, made) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v
  return walk(value) as T
}
