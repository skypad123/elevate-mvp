import { Card, CardHeader, DescriptionList, PageHeader, WithAside } from '@elevate/web-ui'
import { usePortalAuth } from '@elevate/web-ui/portal'
import { PreferencesCard, useT } from '@elevate/web-ui/preferences'
import { StaffCard } from './settings-staff'

export function SettingsPage() {
  const { user } = usePortalAuth()
  const t = useT()
  const role = user?.roles.includes('super_admin') ? t('role.superAdmin') : t('role.supportAgent')
  return (
    <>
      <PageHeader
        eyebrow={t('settings.eyebrow')}
        title={t('settings.support.title')}
        description={t('settings.support.description')}
      />
      <WithAside
        aside={
          <Card as="section">
            <CardHeader title={t('account.title')} />
            <DescriptionList
              items={[
                { label: t('account.email'), value: user?.email },
                { label: t('account.role'), value: role },
              ]}
            />
          </Card>
        }
      >
        <PreferencesCard />
        <StaffCard />
      </WithAside>
    </>
  )
}
