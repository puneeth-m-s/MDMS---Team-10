import { useCallback, useEffect, useState } from 'react'

/**
 * Triggers a periodic refresh tick while the component is mounted and the browser tab is visible.
 * Pauses automatically when the tab is hidden and cleans up immediately on unmount.
 */
export function usePolling(intervalMs = 10_000, enabled = true) {
  const [tick, setTick] = useState(0)
  const [lastSynced, setLastSynced] = useState<Date>(() => new Date())

  const markSynced = useCallback(() => {
    setLastSynced(new Date())
  }, [])

  useEffect(() => {
    if (!enabled) return

    let timer: ReturnType<typeof setInterval> | null = null

    const trigger = () => {
      setTick((value) => value + 1)
      setLastSynced(new Date())
    }

    const start = () => {
      if (timer !== null || document.visibilityState === 'hidden') return
      timer = setInterval(trigger, intervalMs)
    }

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stop()
      } else {
        trigger()
        start()
      }
    }

    start()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [intervalMs, enabled])

  return { tick, lastSynced, markSynced }
}
