import type { LogoSuffix } from '@elevate/tokens'
import type { LucideIcon } from 'lucide-react'
import { Menu as MenuIcon, X } from 'lucide-react'
import { Dialog as RadixDialog } from 'radix-ui'
import { type ReactNode, useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { cn } from '../lib/cn'
import { useT } from '../preferences/PreferencesProvider'
import { Logo } from './Logo'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  /** A count shown beside the label, such as changes waiting for approval. */
  badge?: number
  /** What the count means, for screen readers: "2 waiting for approval". */
  badgeLabel?: string
}

/**
 * The links, and the only part of the menu that scrolls: in a short window the logo above them and
 * the footer below them, with the way to sign out, keep their place.
 */
function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-3 py-1">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'group flex h-control-md shrink-0 items-center gap-3 rounded-control px-3 text-small-strong transition-colors',
              isActive
                ? 'bg-surface text-ink'
                : 'text-ink-secondary hover:bg-surface/70 hover:text-ink',
            )
          }
        >
          <item.icon
            className="size-[18px] group-aria-[current=page]:text-accent-fg"
            strokeWidth={2}
          />
          <span className="flex-1">{item.label}</span>
          {item.badge ? (
            <span className="rounded-sm bg-accent px-1.5 text-caption text-accent-ink">
              {item.badge}
              {item.badgeLabel ? <span className="sr-only"> {item.badgeLabel}</span> : null}
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * Portal chrome: an accent-tinted sidebar with the navigation and a footer (who is signed in, the
 * profile switcher, sign out). The sidebar is as tall as the window and stays put while the page
 * scrolls, so the footer is always in view. Below `md` the sidebar becomes a drawer opened from the header, so
 * the footer is reachable on a phone too.
 */
export function PortalShell({
  portal,
  items,
  footer,
  children,
  tone = 'brand',
}: {
  portal: LogoSuffix
  items: NavItem[]
  footer?: ReactNode
  children: ReactNode
  tone?: 'brand' | 'neutral'
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const { key } = useLocation()
  // Close the drawer on every navigation, whatever caused it: also one to another tab of the page
  // that is open, which changes no path.
  useEffect(() => {
    if (key) setOpen(false)
  }, [key])
  const tint = tone === 'brand' ? 'bg-accent-tint' : 'bg-surface-muted'
  const waiting = items.reduce((n, item) => n + (item.badge ?? 0), 0)

  return (
    <div className="flex min-h-full">
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col self-start overflow-hidden border-r border-border md:flex',
          tint,
        )}
      >
        <div className="shrink-0 px-5 pb-3 pt-6">
          <Logo size="xs" suffix={portal} />
        </div>
        <NavLinks items={items} />
        {footer ? <div className="shrink-0 border-t border-border p-3">{footer}</div> : null}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-3 md:hidden">
          <Logo size="xs" suffix={portal} />
          <RadixDialog.Root open={open} onOpenChange={setOpen}>
            <RadixDialog.Trigger asChild>
              <button
                type="button"
                aria-label={t('ui.menu.open')}
                className="relative rounded-control p-2 text-ink-secondary hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <MenuIcon className="size-5" />
                {waiting ? (
                  <span className="absolute right-1 top-1 size-2 rounded-full bg-accent-line" />
                ) : null}
              </button>
            </RadixDialog.Trigger>
            <RadixDialog.Portal>
              <RadixDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
              <RadixDialog.Content
                className={cn(
                  'fixed inset-y-0 left-0 z-50 flex w-[min(300px,85vw)] flex-col border-r border-border bg-canvas shadow-float focus:outline-none',
                )}
              >
                <div className={cn('flex min-h-0 flex-1 flex-col', tint)}>
                  <div className="flex shrink-0 items-center justify-between px-5 pb-3 pt-5">
                    <RadixDialog.Title asChild>
                      <div>
                        <Logo size="xs" suffix={portal} />
                      </div>
                    </RadixDialog.Title>
                    <RadixDialog.Close
                      aria-label={t('ui.close')}
                      className="rounded-control p-2 text-ink-secondary hover:bg-surface-muted hover:text-ink"
                    >
                      <X className="size-5" />
                    </RadixDialog.Close>
                  </div>
                  <RadixDialog.Description className="sr-only">{portal}</RadixDialog.Description>
                  <NavLinks items={items} onNavigate={() => setOpen(false)} />
                  {footer ? (
                    <div className="shrink-0 border-t border-border p-3">{footer}</div>
                  ) : null}
                </div>
              </RadixDialog.Content>
            </RadixDialog.Portal>
          </RadixDialog.Root>
        </header>
        {/* No maximum width: a page uses the window and lays itself out in more columns. */}
        <main className="w-full flex-1 px-4 py-6 md:px-8 md:py-8 2xl:px-10 3xl:px-12">
          {children}
        </main>
      </div>
    </div>
  )
}
