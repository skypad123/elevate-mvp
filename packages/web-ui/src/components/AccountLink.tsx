import { LogOut, Settings } from 'lucide-react'
import { NavLink, type To } from 'react-router'
import { cn } from '../lib/cn'
import { useT } from '../preferences/PreferencesProvider'
import { Avatar } from './Avatar'
import { Button } from './Button'

/**
 * Who is signed in, as the way to their own settings. No menu item leads there, so this has to read
 * as something to press: an outline and a ground of its own, and the word Settings with its sign.
 */
export function AccountLink({
  to,
  name,
  email,
  avatarUrl,
  className,
}: {
  to: To
  name: string | null | undefined
  email: string | null | undefined
  avatarUrl?: string | null
  className?: string
}) {
  const t = useT()
  return (
    <NavLink
      to={to}
      title={email ?? undefined}
      className={({ isActive }) =>
        cn(
          'group flex min-w-0 items-center gap-2.5 rounded-control border bg-surface px-2.5 py-2 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
          isActive ? 'border-accent-line' : 'border-border-strong',
          className,
        )
      }
    >
      <Avatar name={name || email} url={avatarUrl} size="sm" className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small-strong text-ink">{name || email}</span>
        <span className="flex items-center gap-1 text-note font-semibold text-brand-fg group-hover:underline">
          <Settings className="size-3.5 shrink-0" aria-hidden />
          {t('nav.settings')}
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
