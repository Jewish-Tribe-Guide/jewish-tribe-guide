// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSheetForInAddress, useSheetInAddress } from './useSheetInAddress'

// The Filters sheet, in the address (Dec 6). It was state alone: a tester
// opened Filters, pressed Back (which left the page), then Forward, and the
// page came back with Filters still up.

const NEXT_STATE = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: 'tree' }
const router = {
  push: vi.fn((url: string) => setTimeout(() => window.history.pushState(NEXT_STATE, '', url), 10)),
  replace: vi.fn((url: string) => setTimeout(() => window.history.replaceState(NEXT_STATE, '', url), 10)),
}
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const here = () => window.location.pathname + window.location.search

beforeEach(() => window.history.replaceState(null, '', '/philly/food?q=pizza'))
afterEach(() => vi.clearAllMocks())

describe('useSheetInAddress', () => {
  it('opens as an entry of its own, so Back closes it and stays on the page', async () => {
    const { result } = renderHook(() => useSheetInAddress('filters'))
    expect(result.current.open).toBe(false)

    act(() => void result.current.setOpen(true))
    expect(result.current.open).toBe(true)
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza&sheet=filters'))
    expect(router.push).toHaveBeenCalledTimes(1)

    window.history.back()
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza'))
    expect(result.current.open).toBe(false)

    // And Forward opens it again.
    window.history.forward()
    await waitFor(() => expect(result.current.open).toBe(true))
  })

  // The map writes its own address in place (Dec 14): it waits for the
  // sheet's entry to go first, or its write would land on that entry and
  // go with it.
  it('setOpen settles once the address has moved', async () => {
    const { result } = renderHook(() => useSheetInAddress('search'))
    let opened!: Promise<void>
    act(() => { opened = result.current.setOpen(true) })
    await act(() => opened)
    expect(here()).toBe('/philly/food?q=pizza&sheet=search')
    let closed!: Promise<void>
    act(() => { closed = result.current.setOpen(false) })
    await act(() => closed)
    expect(here()).toBe('/philly/food?q=pizza')
  })

  it('closed on the page, steps back over its entry rather than writing a new one', async () => {
    const { result } = renderHook(() => useSheetInAddress('filters'))
    act(() => void result.current.setOpen(true))
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza&sheet=filters'))

    act(() => void result.current.setOpen(false))
    expect(result.current.open).toBe(false)
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza'))
    expect(router.push).toHaveBeenCalledTimes(1)
    // Our own Back reopens nothing.
    await new Promise((r) => setTimeout(r, 30))
    expect(result.current.open).toBe(false)
  })

  it('keeps a filter chosen while it was open when it closes', async () => {
    const { result } = renderHook(() => useSheetInAddress('filters'))
    act(() => void result.current.setOpen(true))
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza&sheet=filters'))
    // The filters write themselves into the address in place (replace).
    window.history.replaceState(NEXT_STATE, '', '/philly/food?q=pizza&sheet=filters&openNow=1')

    act(() => void result.current.setOpen(false))
    await waitFor(() => expect(here()).toBe('/philly/food?q=pizza&openNow=1'))
  })

  it('opens from the address on a reload', () => {
    window.history.replaceState(null, '', '/philly/food?sheet=filters')
    const { result } = renderHook(() => useSheetInAddress('filters'))
    expect(result.current.open).toBe(true)
  })
})

describe('useSheetForInAddress', () => {
  it('names the sheet by its id, and Back closes it', async () => {
    window.history.replaceState(null, '', '/philly/you')
    const id = '11111111-2222-3333-4444-555555555555'
    const { result } = renderHook(() => useSheetForInAddress('update'))
    expect(result.current.which).toBe(null)

    act(() => void result.current.setWhich(id))
    await waitFor(() => expect(here()).toBe(`/philly/you?sheet=update%2F${id}`))
    window.history.back()
    await waitFor(() => expect(result.current.which).toBe(null))
    window.history.forward()
    await waitFor(() => expect(result.current.which).toBe(id))
  })

  it('opens from the address on a reload, and not for another kind', () => {
    window.history.replaceState(null, '', '/philly/you?sheet=update/abc')
    expect(renderHook(() => useSheetForInAddress('update')).result.current.which).toBe('abc')
    expect(renderHook(() => useSheetInAddress('filters')).result.current.open).toBe(false)
  })
})
