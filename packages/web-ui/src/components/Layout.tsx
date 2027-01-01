import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../lib/cn'

/**
 * The pieces a portal page is laid out with. A page has no maximum width (ADR 015): what changes
 * with the window is how many columns it has, never how long a line of text or a lone field gets.
 */

/** Equal tiles that fill the row: stat cards, short choices. */
export function StatGrid({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-4',
        className,
      )}
      {...rest}
    />
  )
}

/**
 * Cards of one kind. Another column appears as soon as there is room; the last row stays left. On
 * the widest windows the cards themselves grow, so that a few of them do not huddle at one side.
 */
export function CardGrid({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4 2xl:gap-5 3xl:grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))]',
        className,
      )}
      {...rest}
    />
  )
}

/**
 * The page's main content beside a column of facts and settings. The side column has a set width,
 * so every extra pixel goes to the main one. Below `lg` the side column follows the main one.
 */
export function WithAside({
  aside,
  children,
  className,
}: {
  aside: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_25rem]',
        className,
      )}
    >
      <div className="min-w-0 space-y-6">{children}</div>
      <div className="min-w-0 space-y-6">{aside}</div>
    </div>
  )
}

/**
 * Cards side by side, two from `lg` and three from `3xl`, each as tall as what it holds. For
 * sections of equal weight that would be long, thin strips on a line of their own.
 */
export function Columns({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-start gap-6 lg:grid-cols-2 3xl:grid-cols-3 [&>*]:min-w-0',
        className,
      )}
      {...rest}
    />
  )
}

/**
 * One part of a long form: what it is on the left, its fields on the right. The fields sit in a
 * `FieldGrid`, so a wide window puts them beside each other instead of stretching each one.
 */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'grid grid-cols-1 gap-x-10 gap-y-5 rounded-card border border-border bg-surface p-card-pad xl:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[21rem_minmax(0,1fr)] 2xl:p-6',
        className,
      )}
    >
      <div>
        <h2 className="text-h3 text-ink">{title}</h2>
        {description ? (
          <div className="mt-1 max-w-reading text-small text-ink-secondary">{description}</div>
        ) : null}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </section>
  )
}

/** Form fields in columns: one on a phone, two from `md`, three from `3xl`. */
export function FieldGrid({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5 md:grid-cols-2 3xl:grid-cols-3 [&>*]:min-w-0',
        className,
      )}
      {...rest}
    />
  )
}

/** Put on a field in a `FieldGrid` that needs the whole row, such as a long text. */
export const fullRow = 'md:col-span-full'

/** The line above a list: tabs or a count on the left, search and filters on the right. */
export function Toolbar({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('mb-4 flex flex-wrap items-center justify-between gap-3', className)}
      {...rest}
    />
  )
}
