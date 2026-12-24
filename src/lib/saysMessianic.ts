// ── A place that calls itself Messianic is not filed as a shul (Dec 23) ───
// Google files a Messianic congregation under "synagogue", and the
// whole-listing test gave one a draft like any shul's: a Shabbat time, a
// logo, nothing saying what it is. The user, Dec 23: "Yes, flag it". By
// code, from the place's own name or its own site's words; the words are
// quoted, and a person decides. A shul's site that only mentions the
// word (a class on messianic ideas in Jewish thought) is not this.

const IN_NAME = /\bmessianic\b|\byeshua\b|\bjews for jesus\b/i
const ON_SITE = /\bmessianic\s+(?:jewish\s+)?(?:synagogue|congregation|community|fellowship|ministry|judaism|jews?|believers?)\b|\bmessiah\s+yeshua\b|\byeshua\s+(?:the|our|ha-?)\s*(?:messiah|mashiach)\b|\bjews for jesus\b|\bbelievers in (?:yeshua|jesus)\b/i

/** The words by which a place says it is Messianic, or null: its name,
 *  or a phrase on its site that says what it is. */
export function saysMessianic(name: string, siteText = ''): string | null {
  const inName = IN_NAME.exec(name)
  if (inName) return name.trim()
  const m = ON_SITE.exec(siteText)
  if (!m) return null
  const from = Math.max(0, siteText.lastIndexOf('.', m.index) + 1, siteText.lastIndexOf('\n', m.index) + 1)
  const to = Math.min(...[siteText.indexOf('.', m.index + m[0].length), siteText.indexOf('\n', m.index + m[0].length), from + 240].filter((n) => n > 0))
  return siteText.slice(from, to).replace(/\s+/g, ' ').trim()
}
