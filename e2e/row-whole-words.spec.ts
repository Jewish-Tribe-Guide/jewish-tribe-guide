import { expect, test } from '@playwright/test'
import { defaultCommunitySlug, largestCategory, needs, ready } from './helpers'

// A category page's rows on a phone never cut a word off with "…" (the
// user, Dec 8: on Food most rows ended in "…", and what it hid was Meat,
// Dairy or Parve). The facts line shows only the facts that fit whole; a
// long name wraps, with how far it is at its right. Checked in a real
// browser because it is all layout.

test('a phone’s category rows show whole facts and whole names, never “…”', { tag: '@mobile' }, async ({ page, request }) => {
  const community = await defaultCommunitySlug(request)
  const { category } = await largestCategory(request, community)

  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await expect(page.getByTestId('row-facts').first()).toBeVisible()

  const report = await page.evaluate(() => {
    const cut: string[] = []
    let dropped = 0
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid=row-name], [data-testid=row-facts]')) {
      if (el.scrollWidth > el.clientWidth + 1) cut.push(`wider than its line: ${el.textContent}`)
      const style = getComputedStyle(el)
      if (style.textOverflow === 'ellipsis') cut.push(`ends in …: ${el.textContent}`)
    }
    for (const line of document.querySelectorAll<HTMLElement>('[data-testid=row-facts]')) {
      const box = line.getBoundingClientRect()
      for (const fact of line.querySelectorAll<HTMLElement>('[data-row-fact]')) {
        const r = fact.getBoundingClientRect()
        const onLine = r.top < box.bottom - 1
        if (!onLine) {
          dropped++
          continue
        }
        // On the line, a fact is there whole.
        if (r.right > box.right + 1 || r.bottom > box.bottom + 1) cut.push(`fact cut: ${fact.textContent} in ${line.textContent}`)
      }
    }
    // How far it is sits at the right of the name's first line, whole
    // (board rows-distance-right, Dec 12).
    for (const distance of document.querySelectorAll<HTMLElement>('[data-testid=row-distance]')) {
      const name = distance.parentElement!.querySelector<HTMLElement>('[data-testid=row-name]')!
      const d = distance.getBoundingClientRect()
      const n = name.getBoundingClientRect()
      if (d.top > n.top + 8) cut.push(`distance under the name’s first line: ${distance.textContent}`)
      if (d.left < n.right - 1 || distance.scrollWidth > distance.clientWidth + 1) cut.push(`distance cut or over the name: ${distance.textContent}`)
    }
    return { cut, dropped }
  })

  expect(report.cut).toEqual([])
  // Proves the page had something to leave out, so the check above did
  // something: the largest category always has a row too long for a phone.
  needs(report.dropped > 0 ? true : null, 'a row whose facts don’t all fit on a phone')
})
