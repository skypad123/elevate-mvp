import { AccountSettings, usePortalAuth } from '@elevate/web-ui/portal'
import { useT } from '@elevate/web-ui/preferences'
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
      panels={{
        support: (
          <div className="space-y-6">
            <p className="text-body text-ink-secondary">
              {t('userSettings.support.body', { role })}
            </p>
            <StaffCard />
          </div>
        ),
      }}
    />
  )
}
