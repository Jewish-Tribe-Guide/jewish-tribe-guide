'use client'

import { useState, type ComponentProps } from 'react'
import dynamic from 'next/dynamic'

// The sheet, loaded when one first opens and not with the page.
//
// Its library is about 35 KB gzipped. With the page, a category page's
// first JavaScript went from 346 KB to 396 KB against its 380 KB ceiling
// (e2e/budgets.spec.ts, Dec 28), for a sheet most visits never open. So
// it comes the way the editor and Tell us do: when asked for. `warmSheet`
// starts it on the press that will open one, so it's there by the tap.
const Sheet = dynamic(() => import('./Sheet'), { loading: () => null })

/** Starts loading the sheet: call it on a button's pointer-down. */
export const warmSheet = () => void import('./Sheet')

export default function SheetWhenOpened(props: ComponentProps<typeof Sheet>) {
  // Kept once opened, so it's there to slide away when it closes.
  const [opened, setOpened] = useState(props.isOpen)
  if (props.isOpen && !opened) setOpened(true)
  return opened ? <Sheet {...props} /> : null
}
