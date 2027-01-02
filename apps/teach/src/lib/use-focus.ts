import { useEffect, useRef } from 'react'

/**
 * Puts the cursor in the field inside the element this ref is on, and selects what it holds, when
 * `when` becomes true: for a field that someone was led to, or that was just added for them.
 */
export function useFocusWhen<E extends HTMLElement = HTMLDivElement>(when: boolean) {
  const ref = useRef<E>(null)
  useEffect(() => {
    if (!when) return
    const field = ref.current?.querySelector<HTMLElement>(
      'input, textarea, select, [contenteditable="true"], button',
    )
    field?.focus()
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.select()
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [when])
  return ref
}
