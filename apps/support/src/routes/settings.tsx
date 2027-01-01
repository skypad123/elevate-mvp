import { Card, CardHeader } from '@elevate/web-ui'
import { AccountSettings, usePortalAuth } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import { ShieldCheck, Users } from 'lucide-react'
import { api } from '../lib/api'
import { StaffCard } from './settings-staff'

/**
 * The settings of whoever is signed in. Support's own part is the tab for its staff: the role the
 * person has there, and who else works in Support.
 */
export function SettingsPage() {
  const { user } = usePortalAuth()
  const t = useT()
  const role = t(user?.roles.includes('super_admin') ? 'role.superAdmin' : 'role.supportAgent')
  return (
    <AccountSettings
      api={api}
      sections={{
        support: [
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
        ],
      }}
    />
  )
}
