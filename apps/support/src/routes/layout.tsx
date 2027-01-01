import { AccountFooter, Button, EmptyState, PortalShell } from '@elevate/web-ui'
import { RequireRole, usePortalAuth } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import {
  CalendarDays,
  GraduationCap,
  Landmark,
  Layers,
  Receipt,
  ScrollText,
  Settings,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react'
import { Outlet } from 'react-router'
import { useSupportFeatures } from '../lib/queries'

export function SupportLayout() {
  const { user, name, avatarUrl, signOut, hasRole } = usePortalAuth()
  const t = useT()
  // Classes is off in production for all of Part 1; its pages answer 404 there, so no item.
  const classesOn = useSupportFeatures(hasRole('support_agent')).data?.classes === true
  return (
    <RequireRole
      roles={['support_agent']}
      fallback={
        <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-4 px-4">
          <EmptyState
            icon={ShieldAlert}
            tone="danger"
            title={t('staffOnly.title')}
            body={
              user?.email ? t('staffOnly.body', { email: user.email }) : t('staffOnly.body.noEmail')
            }
            action={
              <Button variant="secondary" onClick={signOut}>
                {t('nav.signOut')}
              </Button>
            }
          />
        </div>
      }
    >
      <PortalShell
        portal="Support"
        tone="brand"
        items={[
          { to: '/organisations', label: t('nav.profiles'), icon: GraduationCap },
          { to: '/plans', label: t('nav.plans'), icon: Layers },
          { to: '/people', label: t('nav.people'), icon: Users },
          { to: '/transactions', label: t('nav.transactions'), icon: Receipt },
          ...(classesOn
            ? [
                { to: '/classes', label: t('nav.classes'), icon: CalendarDays },
                // Money is held and paid out by the release job only for class sales.
                { to: '/payouts', label: t('nav.payouts'), icon: Landmark },
              ]
            : []),
          { to: '/insights', label: t('nav.insights'), icon: TrendingUp },
          { to: '/audit', label: t('nav.auditLog'), icon: ScrollText },
          // Support's own. A person's are behind their name.
          { to: '/settings', label: t('nav.settings'), icon: Settings },
        ]}
        footer={
          <AccountFooter
            to="/account"
            label={t('userSettings.title')}
            name={name}
            email={user?.email}
            avatarUrl={avatarUrl}
            onSignOut={() => void signOut()}
          />
        }
      >
        <Outlet />
      </PortalShell>
    </RequireRole>
  )
}
