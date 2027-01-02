import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '../lib/cn'

/** On or off, at once: the label on the left and the switch at the end of the row. */
export function Switch({
  label,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <label htmlFor={id} className="min-w-0 text-small-strong text-ink">
        {label}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'inline-flex h-7 w-12 shrink-0 items-center rounded-pill border border-transparent px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-60',
          checked ? 'bg-brand' : 'bg-ink-tertiary',
        )}
      >
        <span
          className={cn(
            'size-6 rounded-pill bg-surface transition-transform',
            checked ? 'translate-x-[1.15rem]' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  )
}
