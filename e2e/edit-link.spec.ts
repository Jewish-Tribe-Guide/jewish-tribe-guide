import { expect, test } from '@playwright/test'
import { categoryWithHoursField, defaultCommunity, needs, openListingEditor, ready } from './helpers'

// A link that asks to edit a place (`?form=edit`: old bookmarks, messages,
// the admin's older reports) goes to the place's own editor, the one editor
// a place has: the page turned into its form on a phone, the place's column
// on a computer. Until Dec 30 it opened a second editor over the place, a
// half sheet on a phone and a dialog on a computer, with the same form in
// it (the owner, Dec 30, of the two: "is this an easy fix?"). Opens nothing
// that writes.

for (const how of ['the place’s own address', 'the older ?item= address'] as const) {
  test(`an edit link by ${how} opens the place’s own editor, and no second one`, async ({ page, request, isMobile }) => {
    const community = await defaultCommunity(page)
    const { category, item } = await categoryWithHoursField(request, community)
    const link = how === 'the place’s own address' ? `/${community}/${category.id}/${item.id}?form=edit` : `/${community}/${category.id}?form=edit&item=${item.id}`

    await page.goto(link)
    await ready(page)
    const place = page.getByTestId(isMobile ? 'listing-page' : 'listing-column')
    const editor = page.getByTestId('editor-list')
    await expect(editor).toBeVisible()
    await expect(place.getByTestId('place-editor')).toBeVisible()
    // The one editor: in the place, not in a sheet or a dialog over it.
    await expect(page.locator('[role="dialog"]').filter({ has: page.getByTestId('editor-list') })).toHaveCount(0)

    // At the editor's own address, on the place's.
    const url = new URL(page.url())
    expect(url.pathname).toMatch(new RegExp(`^/${community}/${category.id}/[a-z0-9-]+$`))
    expect(url.searchParams.get('form')).toBeNull()
    expect(url.searchParams.get('item')).toBeNull()
    expect(url.searchParams.get('editing')).toBe(`${url.pathname.split('/').pop()}~listing`)

    // And it is the same editor Edit listing on the place opens.
    await page.goto(url.pathname)
    await ready(page)
    await expect(place.getByRole('heading', { name: item.name, exact: true }).first()).toBeVisible()
    needs((await place.getByRole('button', { name: 'Edit listing' }).count()) > 0, `${category.id} can't be edited`)
    await openListingEditor(page, place)
    await expect(editor).toBeVisible()
    await expect.poll(() => new URL(page.url()).searchParams.get('editing')).toBe(url.searchParams.get('editing'))
  })
}
