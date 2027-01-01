import { Card, CardHeader } from '@elevate/web-ui'
import { SettingsSections, SupportAccountSettings, usePortalAuth } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
import { ShieldCheck, Users } from 'lucide-react'
import { api } from '../lib/api'
import { StaffCard } from './settings-staff'

/** The settings of Support itself. A person's own are behind their name (`AccountPage`). */
export function SettingsPage() {
  const t = useT()
  return (
    <SettingsSections
      title={t('supportSettings.title')}
      description={t('supportSettings.description')}
      sections={[
        {
          id: 'staff',
          label: t('supportSettings.section.staff'),
          icon: Users,
          content: <StaffCard />,
        },
      ]}
    />
  )
}

/** The settings of whoever is signed in to Support, with their own access. */
export function AccountPage() {
  const { user } = usePortalAuth()
  const t = useT()
  const role = t(user?.roles.includes('super_admin') ? 'role.superAdmin' : 'role.supportAgent')
  return (
    <SupportAccountSettings
      api={api}
      sections={[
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
