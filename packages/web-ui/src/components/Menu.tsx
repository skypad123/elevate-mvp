import { Check, Ellipsis, type LucideIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '../lib/cn'

export type MenuEntry = {
  key: string
  label: string
  /** A second, quieter line: a role, a status. */
  detail?: string
  /** Where the entry goes. Entries are links, so they open in a new tab with a modifier key. */
  to: string
  current?: boolean
}

/**
 * A button that opens a list of links. For choices that take the user somewhere (switching
 * profile), where a native select would navigate on every arrow key.
 */
export function Menu({
  trigger,
  label,
  entries,
  footer,
  align = 'start',
}: {
  trigger: ReactNode
  /** Accessible name of the menu. */
  label: string
  entries: MenuEntry[]
  /** Extra entries under a separator, such as "Create a company profile". */
  footer?: MenuEntry[]
  align?: 'start' | 'end'
}) {
  const item = (entry: MenuEntry) => (
    <DropdownMenu.Item key={entry.key} asChild>
      <Link
        to={entry.to}
        aria-current={entry.current ? 'page' : undefined}
        className="flex cursor-pointer items-start gap-2 rounded-sm px-3 py-2 text-small text-ink outline-none data-[highlighted]:bg-surface-muted"
      >
        <span className="mt-0.5 size-4 shrink-0 text-brand-fg">
          {entry.current ? <Check className="size-4" /> : null}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{entry.label}</span>
          {entry.detail ? (
            <span className="block truncate text-note text-ink-tertiary">{entry.detail}</span>
          ) : null}
        </span>
      </Link>
    </DropdownMenu.Item>
  )
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          aria-label={label}
          align={align}
          sideOffset={6}
          className={cn(
            'z-50 max-h-[min(70vh,420px)] min-w-[240px] max-w-[320px] overflow-y-auto rounded-card border border-border bg-surface p-1.5 shadow-float',
          )}
        >
          {entries.map(item)}
          {footer?.length ? (
            <>
              <DropdownMenu.Separator className="my-1.5 h-px bg-border" />
              {footer.map(item)}
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export type ActionEntry = {
  key: string
  label: string
  /** A second, quieter line: what it does, for someone who has not pressed it before. */
  detail?: string
  icon?: LucideIcon
  /** For what cannot be undone. */
  danger?: boolean
  /** A page of another site, opened in a new tab. Without it the entry is an action. */
  href?: string
  /** Shown, with `detail` to say why it cannot be done now. */
  disabled?: boolean
  onSelect?: () => void
}

/**
 * A "…" button with what can be done to one thing in a list, such as a course in its row. With a
 * `trigger` of its own it is a button that asks which, such as "Add an item".
 */
export function ActionMenu({
  label,
  entries,
  trigger,
}: {
  label: string
  entries: ActionEntry[]
  trigger?: ReactNode
}) {
  if (entries.length === 0) return null
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {trigger ?? (
          <button
            type="button"
            aria-label={label}
            className="inline-flex size-control-sm shrink-0 items-center justify-center rounded-control border border-border-strong bg-surface text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Ellipsis className="size-[18px]" aria-hidden />
          </button>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          aria-label={label}
          align="end"
          sideOffset={6}
          className="z-50 w-[min(300px,calc(100vw-32px))] rounded-card border border-border bg-surface p-1.5 shadow-float"
        >
          {entries.map(({ key, label: name, detail, icon: Icon, danger, href, ...entry }) => {
            const text = (
              <>
                {Icon ? <Icon className="mt-0.5 size-[18px] shrink-0" aria-hidden /> : null}
                <span className="min-w-0">
                  <span className="block font-semibold">{name}</span>
                  {detail ? (
                    <span className="block text-note text-ink-tertiary">{detail}</span>
                  ) : null}
                </span>
              </>
            )
            return (
              <DropdownMenu.Item
                key={key}
                asChild={!!href}
                disabled={entry.disabled}
                onSelect={entry.onSelect}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-sm px-3 py-2 text-small outline-none data-[disabled]:cursor-default data-[disabled]:text-ink-tertiary data-[highlighted]:bg-surface-muted',
                  danger ? 'text-danger' : 'text-ink',
                )}
              >
                {href ? (
                  <a href={href} target="_blank" rel="noreferrer">
                    {text}
                  </a>
                ) : (
                  text
                )}
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
