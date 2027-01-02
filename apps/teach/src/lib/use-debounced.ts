import { useEffect, useRef } from 'react'

/**
 * Returns a stable function that runs `fn` after `ms` of inactivity (latest args win). A call that is
 * still waiting when the component goes runs then, so that what was typed last is not lost.
 */
// biome-ignore lint/suspicious/noExplicitAny: generic callback wrapper
export function useDebounced<T extends (...args: any[]) => void>(fn: T, ms = 600): T {
  const timer = useRef<number | null>(null)
  const waiting = useRef<Parameters<T> | null>(null)
  const latest = useRef(fn)
  latest.current = fn
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
      if (waiting.current) latest.current(...waiting.current)
      waiting.current = null
    },
    [],
  )
  return ((...args: Parameters<T>) => {
    if (timer.current) window.clearTimeout(timer.current)
    waiting.current = args
    timer.current = window.setTimeout(() => {
      waiting.current = null
      latest.current(...args)
    }, ms)
  }) as T
}
