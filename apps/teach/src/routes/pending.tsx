import { Button, Card, Eyebrow } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useCurrentProfile } from '../lib/profile'

/**
 * What a closed profile shows in place of the portal. Only profiles that Support turned down when
 * it still decided are closed (ADR 017), and their owner opens them by sending the form again.
 */
export function PendingPage() {
  const { profile, role, type, path } = useCurrentProfile()
  const t = useT()
  if (!profile) return null
  return (
    <Card as="section" className="max-w-reading animate-rise space-y-4">
      <div className="flex items-center gap-3">
        <CircleAlert className="size-7 shrink-0 text-warning" aria-hidden />
        <div>
          <Eyebrow>
            {t(
              type === 'corporate' ? 'application.eyebrow.company' : 'application.eyebrow.personal',
            )}
          </Eyebrow>
          <h1 className="text-h1 text-ink">{t('application.title')}</h1>
        </div>
      </div>
      <p className="text-body text-ink-secondary">{t('application.body')}</p>
      {profile.reviewNote ? (
        <div className="space-y-2">
          <p className="text-small text-ink-secondary">{t('application.note')}</p>
          <blockquote className="rounded-card border-l-4 border-warning bg-warning-tint p-4 text-body text-ink">
            {profile.reviewNote}
          </blockquote>
        </div>
      ) : null}
      {role === 'owner' ? (
        <Button asChild variant="accent">
          <Link to={type === 'corporate' ? path('/apply') : '/apply'}>{t('application.open')}</Link>
        </Button>
      ) : (
        <p className="text-small text-ink-secondary">
          {t('application.ownerOnly', { email: profile.owner.email })}
        </p>
      )}
    </Card>
  )
}
