import { Card, CardHeader } from '@elevate/web-ui'
import { SupportAccountSettings, usePortalAuth } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import { ShieldCheck, Users } from 'lucide-react'
import { api } from '../lib/api'
import { StaffCard } from './settings-staff'

/**
 * The settings of whoever is signed in to Support, with who else works there and the person's own
 * access.
 */
export function SettingsPage() {
  const { user } = usePortalAuth()
  const t = useT()
  const role = t(user?.roles.includes('super_admin') ? 'role.superAdmin' : 'role.supportAgent')
  return (
    <SupportAccountSettings
      api={api}
      sections={[
        {
          id: 'staff',
          label: t('userSettings.section.staff'),
          icon: Users,
          content: <StaffCard />,
        },
        {
          id: 'access',
          label: t('userSettings.section.access'),
          icon: ShieldCheck,
          content: (
            <Card as="section">
              <CardHeader
                title={t('userSettings.support.title')}
                description={t('userSettings.support.body', { role })}
              />
            </Card>
          ),
        },
      ]}
    />
  )
}
