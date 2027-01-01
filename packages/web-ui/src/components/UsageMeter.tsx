import { CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

/**
 * How much of a limit is used: a label, the words for it and a bar. Without a limit there is no
 * bar, because there is nothing to be part of. Over the limit the bar is full and carries a sign,
 * since a portal has one hue.
 */
export function UsageMeter({
  label,
  text,
  used,
  limit,
  hint,
  className,
}: {
  label: string
  /** What is used, in words: "3 of 5". */
  text: string
  used: number
  limit: number | null
  hint?: ReactNode
  className?: string
}) {
  const over = limit !== null && used > limit
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-small-strong text-ink-secondary">{label}</p>
        <p className="flex items-center gap-1.5 whitespace-nowrap text-body font-semibold tabular-nums text-ink">
          {over ? <CircleAlert className="size-4 text-warning" aria-hidden /> : null}
          {text}
        </p>
      </div>
      {limit === null ? null : (
        // The words above say the same, so the bar is for the eye only.
        <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-sm bg-surface-sunken">
          <div
            className={cn('h-full rounded-sm', over ? 'bg-warning' : 'bg-accent-line')}
            style={{ width: `${used > 0 ? Math.max(percent, 1) : 0}%` }}
          />
        </div>
      )}
      {hint ? <div className="mt-2 text-note text-ink-tertiary">{hint}</div> : null}
    </div>
  )
}
