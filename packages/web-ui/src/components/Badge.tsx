import { cva, type VariantProps } from 'class-variance-authority'
import { CircleAlert } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { cn } from '../lib/cn'

const badge = cva(
  'inline-flex h-badge shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-2 text-caption',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-muted text-ink-secondary',
        brand: 'bg-brand-tint text-brand-fg',
        accent: 'bg-accent-tint text-accent-fg',
        success: 'bg-success-tint text-success',
        warning: 'bg-warning-tint text-warning',
        danger: 'bg-danger-tint text-danger',
        info: 'bg-info-tint text-info',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>

/** A portal has one hue, so a warning also carries a sign that does not depend on colour. */
export function Badge({ className, tone, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(badge({ tone }), className)} {...rest}>
      {tone === 'warning' ? <CircleAlert className="size-3.5 shrink-0" aria-hidden /> : null}
      {children}
    </span>
  )
}

export type StatusTone = NonNullable<BadgeProps['tone']>

export const statusTone: Record<string, StatusTone> = {
  draft: 'neutral',
  live: 'success',
  on_hold: 'warning',
  archived: 'neutral',
  replaced: 'neutral',
  rejected: 'danger',
  applied: 'warning',
  approved: 'success',
  pending: 'neutral',
  processing: 'info',
  ready: 'success',
  errored: 'danger',
  // A subscription plan's
  scheduled: 'info',
  published: 'success',
  ending: 'warning',
  discontinued: 'neutral',
  active: 'success',
  pending_payment: 'warning',
  refunded: 'danger',
  cancelled: 'neutral',
  succeeded: 'success',
  partially_refunded: 'warning',
}

export function statusLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}
