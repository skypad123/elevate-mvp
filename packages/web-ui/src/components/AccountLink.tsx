import { LogOut, Settings } from 'lucide-react'
import { NavLink, type To } from 'react-router'
import { cn } from '../lib/cn'
import { useT } from '../preferences/PreferencesProvider'
import { Avatar } from './Avatar'
import { Button } from './Button'

/**
 * Who is signed in, as the way to their own settings. No menu item leads there, so the word Settings
 * with its sign says it. That is enough: it has no outline and no ground until it is pointed at.
 */
export function AccountLink({
  to,
  name,
  email,
  avatarUrl,
  label,
  className,
}: {
  to: To
  name: string | null | undefined
  email: string | null | undefined
  avatarUrl?: string | null
  /** In place of "Settings", in a portal whose menu has settings of something else. */
  label?: string
  className?: string
}) {
  const t = useT()
  return (
    <NavLink
      to={to}
      title={email ?? undefined}
      className={cn(
        'group flex min-w-0 items-center gap-3 rounded-control px-2 py-1.5 transition-colors hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
        className,
      )}
    >
      <Avatar name={name || email} url={avatarUrl} size="sm" className="shrink-0 bg-surface" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small-strong text-ink">{name || email}</span>
        <span className="flex items-center gap-1 text-note font-semibold text-brand-fg group-hover:underline">
          <Settings className="size-3.5 shrink-0" aria-hidden />
          {label ?? t('nav.settings')}
        </span>
      </span>
    </NavLink>
  )
}

/** The foot of a portal's menu: the way to your own settings, and the way out beside it. */
export function AccountFooter({
  onSignOut,
  ...link
}: Omit<Parameters<typeof AccountLink>[0], 'className'> & { onSignOut: () => void }) {
  const t = useT()
  return (
    <div className="flex items-center gap-1">
      <AccountLink {...link} className="flex-1" />
      <Button
        variant="ghost"
        size="icon"
        className="shrink-0"
        aria-label={t('nav.signOut')}
        title={t('nav.signOut')}
        onClick={onSignOut}
      >
        <LogOut className="size-4" />
      </Button>
    </div>
  )
}
