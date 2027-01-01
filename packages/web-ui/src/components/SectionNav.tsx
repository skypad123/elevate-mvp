import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { Link, type To } from 'react-router'
import { cn } from '../lib/cn'

export type SectionNavItem = { id: string; label: string; icon: LucideIcon; to: To }
/** Entries that belong together. The heading says what they are about, where that is not plain. */
export type SectionNavGroup = { title?: string; items: SectionNavItem[] }

/**
 * A page's second menu, beside what it opens: the parts of one tab, one shown at a time. The open
 * one carries the lift line at its side. Below `lg` there is no room beside the page, so the same
 * entries stand in one line above it, which scrolls sideways.
 */
export function SectionNav({
  label,
  groups,
  open,
  children,
}: {
  /** What a screen reader calls the menu. */
  label: string
  groups: SectionNavGroup[]
  /** The `id` of the entry that is open. */
  open: string | undefined
  children: ReactNode
}) {
  const nav = useRef<HTMLElement>(null)
  // On a phone the open entry may be past the edge of the line.
  useEffect(() => {
    const current = open ? nav.current?.querySelector<HTMLElement>('[aria-current]') : null
    if (nav.current && current) nav.current.scrollLeft = current.offsetLeft - 16
  }, [open])
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 2xl:grid-cols-[15rem_minmax(0,1fr)]">
      <nav
        ref={nav}
        aria-label={label}
        className="relative flex min-w-0 gap-1 overflow-x-auto lg:sticky lg:top-6 lg:flex-col lg:gap-5"
      >
        {groups.map((group) => (
          <div key={group.title ?? group.items[0]?.id} className="contents lg:block">
            {group.title ? (
              <p className="hidden truncate pb-2 pl-4 text-note font-semibold text-ink-tertiary lg:block">
                {group.title}
              </p>
            ) : null}
            <ul className="contents lg:block lg:border-l lg:border-border">
              {group.items.map((item) => (
                <li key={item.id} className="shrink-0">
                  <Link
                    to={item.to}
                    replace
                    aria-current={item.id === open ? 'page' : undefined}
                    className={cn(
                      'group flex h-control-md items-center gap-2.5 whitespace-nowrap rounded-control px-3 text-small-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus lg:-ml-px lg:rounded-l-none lg:border-l-2 lg:px-4',
                      item.id === open
                        ? 'bg-accent-tint text-ink lg:border-accent-line'
                        : 'text-ink-secondary hover:bg-surface-muted hover:text-ink lg:border-transparent',
                    )}
                  >
                    <item.icon
                      className="size-4 shrink-0 group-aria-[current=page]:text-accent-fg"
                      strokeWidth={2}
                      aria-hidden
                    />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  )
}
