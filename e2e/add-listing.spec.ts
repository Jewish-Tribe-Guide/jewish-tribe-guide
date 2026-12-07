import { expect, test } from '@playwright/test'
import { openAddAPlace, categoryWithDistances, defaultCommunity, ready } from './helpers'

// Adding a place yourself (tracker 115, S2): Tell us, then the box's Add a
// place yourself, opens this page's "What's it called?", then the
// listing's boxes as rows (Oct 11), with Back at each step. The Google
// search itself can't run here (it needs a real Maps key and bills per
// search), so this types a name and takes Next, which reaches the same
// form. Sends nothing.
test('Adding finds the place first, then asks the category’s questions, with Back', async ({ page, request }) => {
  const community = await defaultCommunity(page)
  // Has an address, so it starts with the search.
  const { category } = await categoryWithDistances(request, community)

  await page.goto(`/${community}/${category.id}`)
  await ready(page)
  await openAddAPlace(page)

  // Opened from this category's page, it's added there without asking.
  const add = page.getByRole('dialog', { name: `Add to ${category.pluralLabel}` })
  const search = add.getByPlaceholder('Search by name or address…')
  await expect(search).toBeVisible()
  await search.fill('Kosher Corner')
  await add.getByRole('button', { name: 'Next', exact: true }).click()

  // The listing's boxes as rows (Oct 11), starting with the name typed.
  await expect(add.getByTestId('editor-row-name')).toContainText('Kosher Corner')
  // The name opens where it is (Oct 11, "editorlook"); the header keeps
  // its title, and its Back closes the row first.
  await add.getByTestId('editor-row-name').click()
  await expect(add.getByTestId('editor-open-name').getByRole('textbox', { name: 'Name' })).toBeVisible()
  await expect(add.getByTestId('editor-list')).toBeVisible()
  await add.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(add.getByTestId('editor-open-name')).toHaveCount(0)
  await expect(add.getByTestId('editor-list')).toBeVisible()

  // Back is the header's chevron, before the title: to the search, then
  // the box, which has nothing before it.
  await add.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(search).toHaveValue('Kosher Corner')
  await add.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Tell us' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Back', exact: true })).toHaveCount(0)
})
