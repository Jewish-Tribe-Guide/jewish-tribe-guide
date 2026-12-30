'use client'

import { useEffect, useState, type ComponentProps } from 'react'
import { preloadable } from '@/lib/preloadable'
import type SheetComponent from './Sheet'

// The sheet, loaded when one is first wanted and not with the page.
//
// Its library is about 35 KB gzipped. With the page, a category page's
// first JavaScript went from 346 KB to 396 KB against its 380 KB ceiling
// (e2e/budgets.spec.ts, Dec 28), for a sheet most visits never open. So
// it comes the way a place's own view does (`preloadable`, which draws at
// once when the code is already here, where next/dynamic pauses): started
// on the first press anywhere on a page that has a sheet to open, which
// comes before any tap is finished, so it's there by the tap.
const Sheet = preloadable<ComponentProps<typeof SheetComponent>>(() => import('./Sheet'))

export default function SheetWhenOpened(props: ComponentProps<typeof SheetComponent>) {
  // Kept once opened, so it's there to slide away when it closes.
  const [opened, setOpened] = useState(props.isOpen)
  if (props.isOpen && !opened) setOpened(true)
  useEffect(() => {
    document.addEventListener('pointerdown', Sheet.preload, { once: true, passive: true })
    return () => document.removeEventListener('pointerdown', Sheet.preload)
  }, [])
  return opened ? <Sheet {...props} /> : null
}
