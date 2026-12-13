// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EditorAddLine, EditorOpenCard, editorInputClass } from './editorParts'

// The colour rule (the user, Dec 12): blue is for a link or the one main
// button. In Edit listing, Done and the lines under "Not on the listing
// yet" are the words' own colour, and a box is outlined grey while typing.
describe('Edit listing’s colours', () => {
  it('Done, a + line and a typing box carry no blue', () => {
    render(
      <>
        <EditorOpenCard title="Kosher Store" onClose={() => {}} testId="open">
          <p>choices</p>
        </EditorOpenCard>
        <EditorAddLine title="Kosher" onOpen={() => {}} testId="add" opens="here" />
      </>,
    )
    const done = screen.getByRole('button', { name: 'Done' })
    expect(done.className).toMatch(/\btext-ink\b/)
    expect(done.className).not.toMatch(/primary/)
    expect(screen.getByTestId('add').className).not.toMatch(/primary/)
    expect(editorInputClass).not.toMatch(/primary/)
  })
})
