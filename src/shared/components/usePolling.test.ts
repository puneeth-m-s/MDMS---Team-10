import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePolling } from './usePolling'

describe('usePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('increments tick on interval and stops on unmount', () => {
    const { result, unmount } = renderHook(() => usePolling(10_000))
    expect(result.current.tick).toBe(0)

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(result.current.tick).toBe(1)

    unmount()
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(result.current.tick).toBe(1)
  })

  it('pauses when tab is hidden and resumes when visible', () => {
    const { result } = renderHook(() => usePolling(10_000))

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(30_000)
    })
    expect(result.current.tick).toBe(0)

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current.tick).toBe(1)
  })
})
