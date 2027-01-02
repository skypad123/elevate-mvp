import { Button, EmptyState } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import { ExternalLink, type LucideIcon } from 'lucide-react'
import { useCurrentProfile } from '../lib/profile'

/** For an admin or a standard member who was given nothing yet: who gives it, and that it is fine. */
export function NothingAssigned({ icon, className }: { icon: LucideIcon; className?: string }) {
  const { role, profile } = useCurrentProfile()
  const t = useT()
  const owner = profile?.owner
  return (
    <EmptyState
      icon={icon}
      className={className}
      title={t('dashboard.courses.nothing.title')}
      body={t(`dashboard.courses.nothing.body.${role === 'admin' ? 'admin' : 'member'}`, {
        name: owner?.name ?? owner?.email ?? '',
      })}
      action={
        profile?.siteUrl ? (
          <Button asChild variant="secondary" icon={ExternalLink}>
            <a href={profile.siteUrl} target="_blank" rel="noreferrer">
              {t('dashboard.courses.nothing.site')}
            </a>
          </Button>
        ) : undefined
      }
    />
  )
}

/** Whether what this person has is chosen for them, so that an empty list means "not yet". */
export function useIsGiven(): boolean {
  const { role } = useCurrentProfile()
  return role === 'admin' || role === 'member'
}
